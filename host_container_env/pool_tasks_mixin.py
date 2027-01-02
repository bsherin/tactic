
import os
from qworker import task_worthy
from tactic_app import socketio
from tactic_logging import log
from users import load_user, User


def top_level_paths(paths):
    """A selected directory already includes all its selected descendants."""
    paths = dict.fromkeys(path.rstrip("/") for path in paths)
    result = []
    for path in paths:
        parent = os.path.dirname(path)
        while parent and parent != os.path.dirname(parent):
            if parent in paths:
                break
            parent = os.path.dirname(parent)
        else:
            result.append(path)
    return result


class PoolTasksMixin:

    @task_worthy
    def GetPoolTree(self, data):
        user_id = data["user_id"]
        user_obj = load_user(user_id)
        show_hidden = data["show_hidden"]
        if "base_path" in data:
            base_path = data["base_path"]
        else:
            base_path = None
        if "target_path" in data:
            target_path = data["target_path"]
            return self.pool_backend.get_subtree(user_obj, target_path, show_hidden, base_path)
        else:
            return self.pool_backend.get_tree(user_obj, show_hidden, base_path)

    @task_worthy
    def is_directory_empty(self, data):
        path = data["path"]
        is_empty = self.pool_backend.is_prefix_empty(path)
        return {"success": True, "is_empty": is_empty}

    @task_worthy
    def compress_pool_resource(self, data):
        full_path = data["full_path"]
        user_id = data["user_id"]
        user_obj = load_user(user_id)
        true_path = self.user_to_true(full_path, user_obj)
        if os.path.isfile(true_path):
            self.compress_file_in_place(true_path, user_id)
        else:
            self.compress_directory_in_place(true_path, user_id)
        return {"success": True}

    @task_worthy
    def decompress_archive(self, data):
        full_path = data["full_path"]
        user_id = data["user_id"]
        user_obj = load_user(user_id)
        true_path = self.user_to_true(full_path, user_obj)
        self.decompress_archive_in_places(true_path, user_id)
        return {"success": True}

    @task_worthy
    def pool_event(self, data):
        event_type = data["event_type"]
        path = data["path"]
        dest_path = data["dest_path"]
        is_directory = data["is_directory"]
        self.pool_backend.process_pool_event(
            event_type, path, dest_path, is_directory)
        return {"success": True}

    @task_worthy
    def pool_refresh_event(self, data):
        user_obj = User.get_user_by_username(data["username"])
        if user_obj is None:
            log.warning(
                "Ignoring pool refresh for unknown user",
                username=data["username"],
            )
            return {"success": True}
        socketio.emit(
            "pool-refresh-event",
            {"event_count": data.get("event_count", 1)},
            namespace="/main",
            room=user_obj.get_id(),
        )
        return {"success": True}

    @task_worthy
    def rename_pool_resource_task(self, data):
        the_user = self.get_user_from_data(data)
        new_name = data["new_name"]
        old_path = data["old_path"]
        self.pool_backend.rename_resource(
            old_path, new_name, self, the_user
        )
        return {"success": True}

    @task_worthy
    def delete_pool_resource_task(self, data):
        the_user = self.get_user_from_data(data)
        full_path = data["full_path"]
        return self.pool_backend.delete_resource(full_path, self, the_user)

    @task_worthy
    def delete_pool_resources_task(self, data):
        """Delete a selection as one user operation, including non-empty directories."""
        the_user = self.get_user_from_data(data)
        resources = data.get("resources", [])
        if any(self.pool_backend.is_pool_root(item["full_path"], self, the_user) for item in resources):
            return {"success": False, "message": "The pool root cannot be deleted."}

        paths = top_level_paths(item["full_path"] for item in resources)
        for path in paths:
            result = self.pool_backend.delete_resource(path, self, the_user)
            if isinstance(result, dict) and not result.get("success", True):
                return result
        return {"success": True, "deleted": len(paths)}

    @task_worthy
    def save_text_file_task(self, data):
        the_user = self.get_user_from_data(data)
        file_path = data["file_path"]
        true_path = self.user_to_true(file_path, the_user)
        the_content = data["the_content"]
        with open(true_path, "w") as f:
            f.write(the_content)
        return {"success": True}

    @task_worthy
    def create_pool_directory_task(self, data):
        the_user = self.get_user_from_data(data)
        full_path = data["full_path"]
        self.pool_backend.create_directory(full_path, self, the_user)
        return {"success": True}

    @task_worthy
    def move_pool_resource_task(self, data):
        return self.move_pool_resources_task({**data, "sources": [data["src"]]})

    @task_worthy
    def move_pool_resources_task(self, data):
        the_user = self.get_user_from_data(data)
        backend = self.pool_backend
        root = backend.pool_root(the_user)
        dst = data["dst"].rstrip("/")
        sources = [path.rstrip("/") for path in data["sources"]]
        if root in sources:
            return {"success": False, "message": "The pool root cannot be moved."}
        for path in [dst, *sources]:
            if path != root and not path.startswith(root + "/"):
                return {"success": False, "message": "Choose a location inside your pool."}
            if path != root and any(part in ("", ".", "..") for part in path[len(root) + 1:].split("/")):
                return {"success": False, "message": "Invalid pool path."}
        if not backend.is_directory(dst, the_user):
            return {"success": False, "message": "Choose an existing destination directory."}

        # Check the whole selection before moving anything.
        moves = {}
        for src in top_level_paths(sources):
            if dst == src or dst.startswith(src + "/"):
                return {"success": False, "message": "A directory cannot be moved into itself or its contents."}
            if os.path.dirname(src) == dst:
                continue
            name = os.path.basename(src)
            if name in moves:
                return {"success": False, "message": f"Multiple selected items are named {name}."}
            if not backend.resource_exists(src, the_user):
                return {"success": False, "message": f"Source {src} no longer exists."}
            if backend.resource_exists(os.path.join(dst, name), the_user):
                return {"success": False, "message": f"{name} already exists in {dst}."}
            moves[name] = src
        if not moves:
            return {"success": False, "message": "The selection is already in that directory."}

        moved = []
        for src in moves.values():
            try:
                backend.move_resource(src, dst, self, the_user)
            except Exception as exc:
                return {"success": False, "moved": moved,
                        "message": f"Moved {len(moved)} of {len(moves)} items. Could not move {src}: {exc}"}
            moved.append(src)
        return {"success": True, "moved": moved}

    @task_worthy
    def duplicate_pool_file_task(self, data):
        the_user = self.get_user_from_data(data)
        dst = data["dst"]
        src = data["src"]
        self.pool_backend.duplicate_file(src, dst, self, the_user)
        return {"success": True}

    @task_worthy
    def get_text_from_pool_task(self, data):
        the_user = self.get_user_from_data(data)
        file_path = data["file_path"]
        data = self.pool_backend.read_text(file_path, self, the_user)
        return data

    @task_worthy
    def get_s3_upload_info_task(self, data):
        the_user = self.get_user_from_data(data)
        dest_path = data["dest_path"]
        filename = data["filename"]
        content_type = data["content_type"]
        up_info = self.pool_backend.get_s3_upload_info(dest_path, filename, content_type, the_user)
        return {"success": True, "upload_info": up_info}
