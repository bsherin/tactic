import React, {Fragment, memo, useContext, useEffect} from "react";
import {Menu, MenuDivider, MenuItem} from "@blueprintjs/core";
import {copyToClipboard, getFileExtension, useStateAndRef} from "./utilities_react";
import {getBasename, getFileParentPath, PoolTree, splitFilePath} from "./pool_tree";
import {getBlobPromise, postPromise} from "./communication_react";
import {LibraryMenubar} from "./library_menubars"
import {DialogContext} from "./modal_react";
import {ErrorDrawerContext} from "./error_drawer";
import {doFlash, StatusContext} from "./toaster";
import {icon_dict} from "./combined_metadata";

export {PoolTreeWithContextMenu, PoolMenubar}

const poolDragType = "application/x-tactic-pool-paths";

function withPoolMenuFuncs(WrappedComponent) {
    function WithPoolMenuComponent(props) {
        const dialogFuncs = useContext(DialogContext);
        const errorDrawerFuncs = useContext(ErrorDrawerContext);
        const statusFuncs = useContext(StatusContext);

        function selectedTargets(node = null) {
            const selected = props.list_of_selected || [];
            if (node) {
                return selected.some(item => item.fullpath === node.fullpath) ? selected : [node]
            }
            if (selected.length > 0) return selected;
            return props.selectedNode ? [props.selectedNode] : []
        }

        function pathWithin(path, parent) {
            return path === parent || path.startsWith(`${parent}/`)
        }

        async function runPoolOperation(statusMessage, successMessage, operation, refresh = true) {
            if (statusFuncs) {
                statusFuncs.setStatus({show_spinner: true, status_message: statusMessage})
            }
            try {
                const result = await operation();
                if (result && result.success === false) {
                    throw new Error(result.message || "The pool operation failed")
                }
                if (refresh && props.refreshFunc) {
                    await props.refreshFunc()
                }
                if (statusFuncs) {
                    statusFuncs.stopSpinner();
                    statusFuncs.statusMessage(typeof successMessage === "function" ? successMessage(result) : successMessage)
                }
                return result
            } catch (e) {
                if (refresh && props.refreshFunc) {
                    try {
                        await props.refreshFunc()
                    } catch (_) {
                        // Preserve the original operation error.
                    }
                }
                if (statusFuncs) statusFuncs.clearStatus();
                throw e
            }
        }

        function _copy_func(node = null) {
            if (!props.value && !node) return;
            const targets = selectedTargets(node);
            const paths = targets.length > 0 ? targets.map(item => item.fullpath) : [props.value];
            copyToClipboard(paths.join("\n"));
        }

        async function _rename_func(node = null) {
            if (!props.value && !node) return;
            try {
                const path = node && "isDirectory" in node ? node.fullpath : props.value;
                let new_name = await dialogFuncs.showModalPromise("ModalDialog", {
                    title: "Rename Pool Resource",
                    field_title: "New Name",
                    default_value: getBasename(path),
                    existing_names: [],
                    checkboxes: [],
                    handleClose: dialogFuncs.hideModal,
                });
                const the_data = {new_name: new_name, old_path: path};
                await runPoolOperation(
                    `Renaming ${getBasename(path)} …`,
                    `Renamed ${getBasename(path)}`,
                    () => postPromise("host", "rename_pool_resource_task", the_data)
                );
                const newPath = `${getFileParentPath(path)}/${new_name}`;
                if (props.currentRootPath && pathWithin(props.currentRootPath, path) && props.setRoot) {
                    props.setRoot({fullpath: newPath + props.currentRootPath.slice(path.length)})
                }
                if (props.handleSelectionChange) props.handleSelectionChange([])
            } catch (e) {
                if (e != "canceled") {
                    errorDrawerFuncs.addFromError(`Error renaming`, e)
                }
            }
        }

        async function viewTextFile(node = null) {
            if (!props.value && !node) return;
            try {
                const path = node && "isDirectory" in node && !node.isDirectory ? node.fullpath : props.value;
                if (!path) return;
                props.handleCreateViewer("text", null, null, null, path)
            } catch (e) {
                errorDrawerFuncs.addFromError(`Error viewing text file`, e)
            }
        }

        async function sendNewCell(path, main_id, read_as_dataframe) {
            const ext = getFileExtension(path);
            let code;
            if (read_as_dataframe) {
                if (ext === "csv") {
                    code = `import pandas as pd\ndf = pd.read_csv("${path}")`
                } else if (ext === "parquet") {
                    code = `import pandas as pd\ndf = pd.read_parquet("${path}")`
                } else {
                    code = `import pandas as pd\ndf = pd.read_pickle("${path}")`
                }
            } else {
                if (ext == "pkl") {
                    code = `import pickle\nwith open("${path}", "rb") as f:\n    data = pickle.load(f)`
                } else {
                    code = `with open("${path}") as f:\n    txt = f.read()`
                }
            }

            await postPromise("host",
                "print_code_area_to_console",
                {"console_text": code, "user_id": window.user_id, "local_id": main_id},
                window.global_id);
        }

        async function openInNotebook(node = null) {
            if (!props.value && !node) return;
            try {
                const path = node && "isDirectory" in node && !node.isDirectory ? node.fullpath : props.value;
                let openResources = props.getOpenResources();
                let open_projects = [];
                let open_projects_dict = {};
                let requireNewNotebook;
                if (openResources.length === 0) {
                    requireNewNotebook = true;
                } else {
                    requireNewNotebook = false;
                    for (let entry of openResources) {
                        if (entry.res_type === "project" || entry.res_type === "collection") {
                            open_projects.push(entry.resource_name);
                            open_projects_dict[entry.resource_name] = entry
                        }
                    }
                }
                let [selectedResource, checkResults] = await dialogFuncs.showModalPromise("SelectDialog", {
                    title: "Open resources in notebook",
                    checkboxes: [
                        {
                            "checkname": "create_new_notebook",
                            "checktext": "Create new notebook",
                            "checked": requireNewNotebook,
                            "disabled": requireNewNotebook
                        },
                        {"checkname": "read_as_dataframe", "checktext": "Read as dataframe", "checked": false},
                    ],
                    select_label: "Project",
                    cancel_text: "Cancel",
                    submit_text: "Open",
                    option_list: open_projects,
                    handleClose: dialogFuncs.hideModal,
                });
                if (checkResults["create_new_notebook"]) {
                    props.handleCreateViewer("new-notebook", null, async (main_id) => await sendNewCell(path, main_id, checkResults["read_as_dataframe"]))
                } else {
                    props.setSelectedTabId(open_projects_dict[selectedResource].id);
                    await sendNewCell(path, open_projects_dict[selectedResource].local_id, checkResults["read_as_dataframe"])
                }

            } catch (e) {
                errorDrawerFuncs.addFromError(`Error opening in notebook`, e)
            }
        }

        function moveLabel(paths) {
            return paths.length === 1 ? getBasename(paths[0]) : `${paths.length} items`
        }

        async function moveResources(sources, dst) {
            if (!sources.length || !dst) return;
            let moved;
            try {
                const result = await runPoolOperation(
                    `Moving ${moveLabel(sources)} …`,
                    result => `Moved ${moveLabel(result.moved)} to ${getBasename(dst)}`,
                    () => postPromise("host", "move_pool_resources_task", {sources, dst})
                );
                moved = result.moved
            } catch (e) {
                errorDrawerFuncs.addFromError(`Error moving ${moveLabel(sources)}`, e);
                moved = e.moved
            }
            if (!moved?.length) return;
            const src = moved.find(path => props.currentRootPath && pathWithin(props.currentRootPath, path));
            if (src && props.setRoot) {
                const newPath = `${dst.replace(/\/$/, "")}/${getBasename(src)}`;
                props.setRoot({fullpath: newPath + props.currentRootPath.slice(src.length)})
            }
            if (props.handleSelectionChange) props.handleSelectionChange([])
        }

        async function _move_resource(node = null) {
            const targets = selectedTargets(node);
            if (!targets.length) return;
            const sources = targets.map(item => item.fullpath);
            const initialDirectory = targets[0].isDirectory ? sources[0] : getFileParentPath(sources[0]);
            try {
                const dst = await dialogFuncs.showModalPromise("SelectAddressDialog", {
                    title: `Select a destination for ${moveLabel(sources)}`,
                    selectType: "folder",
                    initial_address: sources.length > 1 && props.currentRootPath ? props.currentRootPath : initialDirectory,
                    initial_name: "",
                    showName: false,
                    handleClose: dialogFuncs.hideModal,
                });
                await moveResources(sources, dst)
            } catch (e) {
                if (e != "canceled") {
                    errorDrawerFuncs.addFromError(`Error moving resource`, e)
                }
            }
        }

        async function _duplicate_file(node = null) {
            if (!props.value && !node) return;

            try {
                const sNode = node && "isDirectory" in node ? node : props.selectedNode;
                if (sNode.isDirectory) {
                    doFlash("You can't duplicate a directory");
                    return
                }
                const src = sNode.fullpath;
                const [initial_address, initial_name] = splitFilePath(sNode.fullpath);
                let dst = await dialogFuncs.showModalPromise("SelectAddressDialog", {
                    title: "Duplicate a file",
                    selectType: "folder",
                    initial_address: initial_address,
                    initial_name: initial_name,
                    showName: true,
                    handleClose: dialogFuncs.hideModal,
                });
                const the_data = {dst, src};
                await runPoolOperation(
                    `Duplicating ${getBasename(src)} …`,
                    `Duplicated ${getBasename(src)}`,
                    () => postPromise("host", "duplicate_pool_file_task", the_data)
                );
            } catch (e) {
                if (e != "canceled") {
                    errorDrawerFuncs.addFromError(`Error duplicating file`, e)
                }
            }
        }

        async function _add_directory(node = null) {
            if (!props.value && !node) return;

            try {
                const sNode = node && "isDirectory" in node ? node : props.selectedNode;
                let initial_address;
                if (sNode.isDirectory) {
                    initial_address = sNode.fullpath
                } else {
                    initial_address = getFileParentPath(sNode.fullpath)
                }
                let full_path = await dialogFuncs.showModalPromise("SelectAddressDialog", {
                    title: "Add a Pool Directory",
                    selectType: "folder",
                    initial_address: initial_address,
                    initial_name: "New Directory",
                    showName: true,
                    handleClose: dialogFuncs.hideModal,
                });
                const the_data = {full_path: full_path};
                await runPoolOperation(
                    "Creating directory …",
                    `Created ${getBasename(full_path)}`,
                    () => postPromise("host", "create_pool_directory_task", the_data)
                );
            } catch (e) {
                if (e != "canceled") {
                    errorDrawerFuncs.addFromError(`Error adding directory`, e)
                }
            }
        }

        async function _delete_func(node = null) {
            if (!props.value && !node) return;
            try {
                const targets = selectedTargets(node);
                if (targets.length === 0) return;
                let confirm_text;
                if (targets.length > 1) {
                    const directoryCount = targets.filter(item => item.isDirectory).length;
                    confirm_text = `Delete ${targets.length} selected items?`;
                    if (directoryCount > 0) {
                        confirm_text += ` This includes ${directoryCount} director${directoryCount === 1 ? "y" : "ies"} and everything inside.`
                    }
                } else {
                    const target = targets[0];
                    const basename = getBasename(target.fullpath);
                    confirm_text = target.isDirectory
                        ? `Delete the directory ${basename} and everything inside it?`
                        : `Are you sure that you want to delete ${basename}?`;
                }

                await dialogFuncs.showModalPromise("ConfirmDialog", {
                    title: "Delete resource",
                    text_body: confirm_text,
                    cancel_text: "do nothing",
                    submit_text: "delete",
                    handleClose: dialogFuncs.hideModal,
                });
                const resources = targets.map(target => ({
                    full_path: target.fullpath,
                    is_directory: target.isDirectory
                }));
                await runPoolOperation(
                    `Deleting ${targets.length === 1 ? getBasename(targets[0].fullpath) : `${targets.length} items`} …`,
                    `Deleted ${targets.length === 1 ? getBasename(targets[0].fullpath) : `${targets.length} items`}`,
                    () => postPromise("host", "delete_pool_resources_task", {resources})
                );
                if (props.handleSelectionChange) props.handleSelectionChange([])
            } catch (e) {
                if (e != "canceled") {
                    errorDrawerFuncs.addFromError(`Error deleting`, e)
                }
            }
        }

        function _showPoolImport(node = null) {
            let initial_directory;
            const sNode = node && "isDirectory" in node ? node : props.selectedNode;
            if (sNode && sNode.isDirectory) {
                initial_directory = sNode.fullpath
            } else {
                initial_directory = props.currentRootPath
            }
            dialogFuncs.showModal("FileImportDialog", {
                title: "Import To Pool",
                res_type: "pool",
                allowed_file_types: null,
                checkboxes: [],
                process_handler: props.add_to_pool,
                chunking: true,
                chunkSize: 1024 * 1000 * 25,
                forceChunking: true,
                tsocket: props.tsocket,
                combine: false,
                show_csv_options: false,
                after_upload: props.refreshFunc,
                show_address_selector: true,
                allowFolderSelection: true,
                initial_address: initial_directory,
                handleClose: dialogFuncs.hideModal,
                handleCancel: null,
                use_s3: window.use_s3,
            });
        }

        async function _downloadFile(node = null) {
            if (!props.value && !node) return;

            try {
                const sNode = node && "isDirectory" in node ? node : props.selectedNode;
                if (sNode.isDirectory) {
                    doFlash("You can't download a directory");
                    return
                }
                const src = sNode.fullpath;

                let new_name = await dialogFuncs.showModalPromise("ModalDialog", {
                    title: "Download File",
                    field_title: "New File Name",
                    default_value: getBasename(src),
                    existing_names: [],
                    checkboxes: [],
                    handleClose: dialogFuncs.hideModal,
                });
                const the_data = {src};
                let [data, , xhr] = await runPoolOperation(
                    `Downloading ${getBasename(src)} …`,
                    `Downloaded ${new_name}`,
                    () => getBlobPromise("download_pool_file", the_data),
                    false
                );
                if (xhr.status === 200) {
                    // Create a download link and trigger the download
                    let url = window.URL.createObjectURL(data);
                    let a = document.createElement('a');
                    a.href = url;
                    a.download = new_name; // Set the desired file name
                    // noinspection XHTMLIncompatabilitiesJS
                    document.body.appendChild(a);
                    a.click();
                    window.URL.revokeObjectURL(url);
                }
            } catch (e) {
                if (e != "canceled") {
                    errorDrawerFuncs.addFromError(`Error downloading from pool`, e)
                }
            }
        }

        async function _add_to_pool(myDropZone, setCurrentUrl, current_value) {
            if (!window.use_s3) {
                let new_url = `import_pool/${window.global_id}`;
                myDropZone.options.url = new_url;
                setCurrentUrl(new_url);
                myDropZone.processQueue();
            } else {
                for (let file of myDropZone.getQueuedFiles()) {
                    myDropZone.emit("processing", file);
                    let resp = await postPromise("host", "get_s3_upload_info_task", {
                        filename: file.name,
                        content_type: file.type || "application/octet-stream",
                        dest_path: current_value
                    });

                    if (!resp.success) {
                        myDropZone.emit("error", file, resp.message);
                        errorDrawerFuncs.addErrorDrawerEntry({
                            title: "Failed to get presign",
                            content: resp.message
                        });
                        return;
                    }

                    const {url, fields, key, bucket, content_type} = resp.upload_info;

                    const fd = new FormData();
                    Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
                    fd.append("file", file);

                    try {
                        const xhr = new XMLHttpRequest();
                        xhr.open("POST", url, true);
                        xhr.upload.onprogress = (e) => {
                            if (e.lengthComputable) {
                                const pct = (e.loaded / e.total) * 100;
                                myDropZone.emit("uploadprogress", file, pct, e.loaded);
                            } else {
                                myDropZone.emit("uploadprogress", file, 50, 0);
                            }
                        };
                        xhr.onload = async () => {
                            if (xhr.status >= 200 && xhr.status < 300) {
                                // S3 presigned POST usually returns 204 or 201
                                myDropZone.emit("success", file, xhr.responseText);
                                myDropZone.emit("complete", file);
                            } else {
                                const msg = xhr.responseText || `Status ${xhr.status}`;
                                myDropZone.emit("error", file, msg);
                                errorDrawerFuncs.addErrorDrawerEntry({
                                    title: "S3 upload failed",
                                    content: msg
                                });
                            }
                        };

                        xhr.onerror = () => {
                            myDropZone.emit("error", file, "Network error");
                            const msg = xhr.responseText || `Status ${xhr.status}`;
                            myDropZone.emit("error", file, msg);
                            errorDrawerFuncs.addErrorDrawerEntry({
                                title: "S3 upload failed",
                                content: "Network error"
                            });
                        };

                        xhr.send(fd);
                    } catch (e) {
                        myDropZone.emit("error", file, e.message);
                        errorDrawerFuncs.addErrorDrawerEntry({
                            title: "S3 upload failed",
                            content: e.message
                        });
                    }
                }
            }
        }

        function handleDragStart(e, node) {
            const sources = selectedTargets(node).map(item => item.fullpath);
            e.stopPropagation();
            e.dataTransfer.setData(poolDragType, JSON.stringify(sources))
        }

        async function handleDrop(e, dst) {
            const files = e.dataTransfer.files;
            if (files.length != 0) {
                dialogFuncs.showModal("FileImportDialog", {
                    title: "Import To Pool",
                    res_type: "pool",
                    allowed_file_types: null,
                    checkboxes: [],
                    chunking: true,
                    chunkSize: 1024 * 1000 * 25,
                    forceChunking: true,
                    process_handler: _add_to_pool,
                    tsocket: props.tsocket,
                    combine: false,
                    show_csv_options: false,
                    after_upload: props.refreshFunc,
                    show_address_selector: true,
                    allowFolderSelection: true,
                    initial_address: dst,
                    handleClose: dialogFuncs.hideModal,
                    handleCancel: null,
                    initialFiles: files,
                    use_s3: window.use_s3,
                });
            } else {
                const paths = e.dataTransfer.getData(poolDragType);
                if (paths) {
                    await moveResources(JSON.parse(paths), dst)
                }
            }

        }


        return (
            <WrappedComponent
                _copy_func={_copy_func}
                _rename_func={_rename_func}
                viewTextFile={viewTextFile}
                sendNewCell={sendNewCell}
                openInNotebook={openInNotebook}
                _move_resource={_move_resource}
                handleDragStart={handleDragStart}
                _duplicate_file={_duplicate_file}
                _add_directory={_add_directory}
                _delete_func={_delete_func}
                _showPoolImport={_showPoolImport}
                _downloadFile={_downloadFile}
                handleDrop={handleDrop}
                {...props}
            />
        )
    }

    return memo(WithPoolMenuComponent)
}

function PoolTreeWithContextMenu(props) {
    props = {
        setRoot: () => {
        },
        value: null,
        currentRootPath: null,
        selectedNode: null,
        showHidden: false,
        getOpenResources: null,
        allow_import_and_download: false,
        select_type: "both",
        registerTreeRefreshFunc: null,
        user_id: window.user_id,
        tsocket: null,
        handleDrop: null,
        showSecondaryLabel: false,
        handleNodeClick: null,
        handleCreateViewer: null,
        ...props
    }

    function renderContextMenu(lprops) {
        const selected = props.list_of_selected || [];
        const appliesToSelection = lprops.node && selected.some(item => item.fullpath === lprops.node.fullpath);
        const selectionCount = appliesToSelection ? selected.length : 1;
        const isMultiSelection = selectionCount > 1;
        return (
            <Menu>
                {lprops.node && lprops.node.isDirectory &&
                    <Fragment>
                        <MenuItem icon="folder-shared-open"
                                  onClick={async () => {
                                      props.setRoot(lprops.node)
                                  }}
                                  text="Set Root"/>
                        <MenuDivider/>
                    </Fragment>
                }

                <MenuItem icon="clipboard"
                          onClick={async () => {
                              props._copy_func(lprops.node)
                          }}
                          text={isMultiSelection ? `Copy ${selectionCount} Paths` : "Copy Path"}/>
                {lprops.node && !lprops.node.isDirectory && props.handleCreateViewer &&
                    <Fragment>
                        <MenuItem icon="eye-open"
                                  onClick={async () => {
                                      await props.viewTextFile(lprops.node)
                                  }}
                                  text="View as Text"/>
                        <MenuItem icon="code"
                                  onClick={async () => {
                                      await props.openInNotebook(lprops.node)
                                  }}
                                  text="Open in Notebook"/>

                    </Fragment>
                }
                <MenuDivider/>
                <MenuItem icon="edit"
                          disabled={isMultiSelection}
                          onClick={async () => {
                              await props._rename_func(lprops.node)
                          }}
                          text="Rename Resource"/>
                <MenuItem icon="inheritance"
                          onClick={async () => {
                              await props._move_resource(lprops.node)
                          }}
                          text={isMultiSelection ? `Move ${selectionCount} Selected Items` : "Move Resource"}/>
                <MenuItem icon="duplicate"
                          disabled={isMultiSelection}
                          onClick={async () => {
                              await props._duplicate_file(lprops.node)
                          }}
                          text="Duplicate File"/>
                <MenuItem icon="folder-close"
                          onClick={async () => {
                              await props._add_directory(lprops.node)
                          }}
                          text="Create Directory"/>
                <MenuItem icon="trash"
                          onClick={async () => {
                              await props._delete_func(lprops.node)
                          }}
                          intent="danger"
                          text={isMultiSelection ? `Delete ${selectionCount} Selected Items` : "Delete Resource"}/>
                {props.allow_import_and_download &&
                    <Fragment>
                        <MenuDivider/>
                        <MenuItem icon="cloud-upload"
                                  onClick={async () => {
                                      props._showPoolImport(lprops.node)
                                  }}
                                  text="Show Import Dialog"/>
                        <MenuItem icon="download"
                                  onClick={async () => {
                                      await props._downloadFile(lprops.node)
                                  }}
                                  text="Download from Pool"/>
                    </Fragment>
                }

            </Menu>
        );
    }

    return (
        <PoolTree
            value={props.value}
            currentRootPath={props.currentRootPath}
            showHidden={props.showHidden}
            setRoot={props.setRoot}
            renderContextMenu={renderContextMenu}
            select_type={props.select_type}
            tsocket={props.tsocket}
            handleDrop={props.handleDrop}
            showSecondaryLabel={props.showSecondaryLabel}
            handleNodeClick={props.handleNodeClick}
            {...props}
        />
    );
}

PoolTreeWithContextMenu = withPoolMenuFuncs(PoolTreeWithContextMenu)

function PoolMenubar(props) {

    const [, setSelectedType, selectedTypeRef] = useStateAndRef(props.selected_resource.res_type);

    useEffect(() => {
        setSelectedType(props.selected_resource.res_type)
    }, [props.selected_resource]);

    function context_menu_items() {
        return [];
    }

    function noArg(theFunc)  {
        return () => theFunc()
    }

    function menu_specs() {
        if (props.multi_select) {
            return {
                Inspect: [
                    {name_text: `Copy ${props.list_of_selected.length} Paths`, icon_name: "clipboard", click_handler: noArg(props._copy_func), multi_select: true}
                ],
                Edit: [
                    {name_text: `Move ${props.list_of_selected.length} Selected Items`, icon_name: "inheritance", click_handler: noArg(props._move_resource), multi_select: true},
                    {name_text: `Delete ${props.list_of_selected.length} Selected Items`, icon_name: "trash", click_handler: noArg(props._delete_func), multi_select: true}
                ]
            }
        }
        return {
            Inspect: [
                {name_text: "Copy Path", icon_name: "clipboard", click_handler: noArg(props._copy_func)},
                {name_text: "View As Text File", icon_name: "eye-open", click_handler: noArg(props.viewTextFile)},
                {name_text: "Open in Notebook", icon_name: "code", click_handler: noArg(props.openInNotebook)}
            ],
            Edit: [
                {name_text: "Rename Resource", icon_name: "edit", click_handler: noArg(props._rename_func)},
                {name_text: "Move Resource", icon_name: "inheritance", click_handler: noArg(props._move_resource)},
                {name_text: "Duplicate File", icon_name: "duplicate", click_handler: noArg(props._duplicate_file)},
                {name_text: "Create Directory", icon_name: "folder-close", click_handler: noArg(props._add_directory)},
                {name_text: "Delete Resource", icon_name: "trash", click_handler: noArg(props._delete_func)},
            ],
            Transfer: [
                {name_text: "Show Import Dialog", icon_name: "cloud-upload", click_handler: noArg(props._showPoolImport)},
                {name_text: "Download File", icon_name: "download", click_handler: props._downloadFile}
            ]
        };
    }

    return <LibraryMenubar sendContextMenuItems={props.sendContextMenuItems}
                           connection_status={props.connection_status}
                           context_menu_items={context_menu_items()}
                           selected_rows={props.selected_rows}
                           selectedTypeRef={selectedTypeRef}
                           selected_resource={props.selected_resource}
                           resource_icon={icon_dict["pool"]}
                           menu_specs={menu_specs()}
                           multi_select={props.multi_select}
                           controlled={props.controlled}
                           am_selected={props.am_selected}
                           tsocket={props.tsocket}
                           showRefresh={true}
                           refreshTab={props.refreshFunc}
                           closeTab={null}
                           resource_name=""
    />
}

PoolMenubar = withPoolMenuFuncs(PoolMenubar)

PoolMenubar = memo(PoolMenubar);
