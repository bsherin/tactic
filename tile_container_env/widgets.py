import uuid
import threading
import traceback
from functools import wraps
import io
import copy
import sys
import nltk
import pandas as _pd
import base64

from botocore.docs.bcdoc import style

PPI = 100

Tile = None
in_pseudo_tile = False

from other_api_mixin import nltk_available
from document_object import TacticDocument
from tactic_logging import log

if nltk_available:
    html_table_classes = [_pd.DataFrame, nltk.FreqDist, dict, _pd.Series, list, TacticDocument]
else:
    html_table_classes = [_pd.DataFrame, dict, _pd.Series, list, TacticDocument]


def is_html_table_class(obj):
    return any(isinstance(obj, cls) for cls in html_table_classes)


def is_widget_render(x):
    return type(x) == dict and "is_widget" in x and x["is_widget"] is True


def to_camel_case(s: str) -> str:
    if s == "float":
        return "cssFloat"
    parts = s.split("-")
    return parts[0] + "".join(word.capitalize() for word in parts[1:])


def to_react_style(style):
    if type(style) == dict:
        return {to_camel_case(k): v for k, v in style.items()}
    return style


# noinspection PyProtectedMember
class Widget(object):
    extra_fields = ["style", "to_render"]
    function_fields = ["on_change", "on_click"]
    defaults = {}

    def __init__(self, wdata, runner_type="tile", runner_id=None):
        if "name" in wdata:
            self.widgetId = wdata["name"]
        else:
            self.widgetId = "a" + str(uuid.uuid4())
        self.runner_type = runner_type
        self.runner_id = runner_id
        self.parent = None
        self.widget_data = {}
        self.to_render = False
        self.base_render = {"is_widget": True, "widgetKind": self.widget_kind, "widgetId": self.widgetId}
        self.initialize(wdata)
        return

    def __repr__(self):
        return f"Widget(name={self.widget_kind})"

    def initialize(self, wdata):
        self._value = wdata.get("value", None)
        for attr in self.extra_fields:
            if attr in wdata:
                if attr == "style":
                    setattr(self, attr, to_react_style(wdata[attr]))
                else:
                    setattr(self, attr, wdata[attr])
            elif attr in self.defaults:
                setattr(self, attr, self.defaults[attr])
            else:
                setattr(self, attr, None)

        for ffield in self.function_fields:
            func = wdata.get(ffield, None)
            if func is not None and type(func).__name__ == "method":
                setattr(self, ffield, func.__name__)
                setattr(self, f"{ffield}_is_method", is_class_method(func))
            else:
                setattr(self, ffield, None)
                setattr(self, f"{ffield}_is_method", False)

        return

    def compile_save_dict(self):
        result = {
            "value": self._value,
        }
        return result

    def recreate_from_save(self, save_dict):
        for attr, attr_val in save_dict.items():
            if attr == "value":
                self._value = attr_val
            else:
                setattr(self, attr, attr_val)

    def preprocess_widget_data(self, widget_data):
        return widget_data

    def update_exports_if_necessary(self):
        current_exports = Tile.get_export_type_info()
        if Tile.exports_have_changed(current_exports):
            Tile._last_exports = current_exports
            Tile._tworker.post_to_main("update_pipe_dict_task",
                                       {"exports": current_exports,
                                        "tile_id": Tile._tworker.my_id,
                                        "tile_name": Tile.tile_name})

    def set(self, widget_data):
        widget_data = self.preprocess_widget_data(widget_data)
        for attr in self.extra_fields:
            if attr in widget_data:
                if attr == "style":
                    setattr(self, attr, to_react_style(widget_data[attr]))
                else:
                    setattr(self, attr, widget_data[attr])
        if "value" in widget_data:
            self._value = widget_data["value"]
        rdict = self.base_render.copy()
        rdict["widgetData"] = self.widget_data_dict()
        if self.runner_type == "console":
            rdict["console_id"] = self.runner_id
            Tile.emit_console_message("consoleWidgetUpdate", rdict)
        elif self.runner_type == "export_viewer":
            Tile.emit_export_viewer_message("exportViewerWidgetUpdate", rdict)
        else:
            rdict["tile_id"] = self.runner_id
            Tile._tworker.emit_tile_message("tileWidgetUpdate", rdict)
        if "value" in widget_data:
            if self.on_change is not None:
                if self.on_change_is_method:
                    getattr(Tile, self.on_change)(self._value)
                    self.update_exports_if_necessary()
                else:
                    if in_pseudo_tile:
                        getattr(sys.modules["pseudo_tile_base"], self.on_change)(self._value)
                    else:
                        getattr(sys.modules["tile_env"], self.on_change)(self._value)
        if not self.runner_type in ["console", "export_viewer"]:
            Tile._tworker.send_updated_reload_dict()

    def action(self, value=None):
        if self.on_click is not None:
            if self.on_click_is_method:
                getattr(Tile, self.on_click)(value)
                self.update_exports_if_necessary()
            else:
                if in_pseudo_tile:
                    getattr(sys.modules["pseudo_tile_base"], self.on_click)(value)
                else:
                    getattr(sys.modules["tile_env"], self.on_click)(value)

    def get(self, _data):
        return self.widget_data_dict()

    def widget_data_dict(self):
        res = {"value": self.value}
        for attr in self.extra_fields:
            res[attr] = getattr(self, attr, None)
        return res

    def render(self):
        rdict = self.base_render.copy()
        rdict["widgetData"] = self.widget_data_dict()
        return rdict

    @property
    def value(self):
        return self._value

    @value.setter
    def value(self, new_value):
        self.set({"value": new_value})
        return

    def show(self):
        new_data = copy.copy(sys.stdout.data)
        new_data.update(self.render())
        self.runner_id = new_data["console_id"]
        new_data["force_open"] = True
        new_data["console_message"] = "consoleCodeWidget"
        new_data["counter"] = sys.stdout.counter
        sys.stdout.counter += 1
        Tile.emit_console_message("consoleCodeWidget", new_data)
        return


class ContainerWidget(Widget):
    def widget_data_dict(self):
        res = {"value": self.value}
        for attr in self.extra_fields:
            if attr == "widgets":
                widget_object_list = getattr(self, attr, None)
                if widget_object_list is not None:
                    widget_renders = [w.render() for w in widget_object_list]
                else:
                    widget_renders = []
                res[attr] = widget_renders
            else:
                res[attr] = getattr(self, attr, None)
        return res

    def set(self, widget_data):
        if "widgets" in widget_data:
            widget_object_list = widget_data["widgets"]
            if widget_object_list is not None:
                for w in widget_object_list:
                    w.parent = self
            super().set(widget_data)
            if self.parent is not None:
                self.parent.update_from_child()
        else:
            super().set(widget_data)

    def update_from_child(self):
        rdict = self.base_render.copy()
        rdict["widgetData"] = self.widget_data_dict()
        if self.runner_type == "console":
            rdict["console_id"] = self.runner_id
            Tile.emit_console_message("consoleWidgetUpdate", rdict)
        elif self.runner_type == "export_viewer":
            Tile.emit_export_viewer_message("exportViewerWidgetUpdate", rdict)
        else:
            rdict["tile_id"] = self.runner_id
            Tile._tworker.emit_tile_message("tileWidgetUpdate", rdict)

def is_class_method(func):
    qn = getattr(func, '__qualname__', '')
    return '.' in qn


class ButtonWidget(Widget):
    widget_kind = "button"
    extra_fields = ["text", "fill", "icon", "intent", "variant", "size", "style", "to_render", "helperText"]
    defaults = {"text": "Button", "fill": False, "icon": None, "intent": None,
                "variant": "solid", "size": "medium", "style": None, "to_render": False,
                "helperText": None}


class CollapseWidget(ContainerWidget):
    widget_kind = "collapse"
    extra_fields = ["widgets", "label", "startOpen", "direction", "intent", "variant", "size", "className", "to_render"]
    defaults = {"widgets": [], "label": "collapse", "startOpen": True,
                "variant": "outlined", "size": "medium", "style": None,
                "direction": "vertical", "intent": None, "className": None, "to_render": False}

class InputWidget(Widget):
    widget_kind = "input"
    extra_fields = ["fill", "label", "inline", "style", "to_render", "helperText"]
    defaults = {"fill": False, "label": "", "inline": False, "style": None, "to_render": False, "helperText": None}

    def initialize(self, wdata):
        super().initialize(wdata)
        if "on_change" not in wdata:
            self.on_change = None

class IntegerWidget(Widget):
    widget_kind = "integer"
    extra_fields = ["fill", "label", "inline", "style", "to_render", "helperText"]
    defaults = {"fill": False, "label": "", "inline": False, "style": None, "to_render": False, "helperText": None}

    def initialize(self, wdata):
        super().initialize(wdata)
        if "on_change" not in wdata:
            self.on_change = None

class FloatWidget(Widget):
    widget_kind = "float"
    extra_fields = ["fill", "label", "inline", "style", "to_render", "helperText"]
    defaults = {"fill": False, "label": "", "inline": False, "style": None, "to_render": False, "helperText": None}

    def initialize(self, wdata):
        super().initialize(wdata)
        if "on_change" not in wdata:
            self.on_change = None

class SliderWidget(Widget):
    widget_kind = "slider"
    extra_fields = ["min", "max", "stepSize", "labelStepSize", "style", "to_render"]
    defaults = {"min": 0, "max": 10, "stepSize": 1, "labelStepSize": 1, "style": None, "to_render": False}

    def initialize(self, wdata):
        super().initialize(wdata)
        if "on_change" not in wdata:
            self.on_change = None


class ProgressBarWidget(Widget):
    widget_kind = "progressBar"
    extra_fields = ["stripes", "intent", "style", "to_render", "helperText"]
    defaults = {"stripes": False, "intent": None, "style": None, "to_render": False, "helperText": None}

    def initialize(self, wdata):
        super().initialize(wdata)
        if "on_change" not in wdata:
            self.on_change = None


class SwitchWidget(Widget):
    widget_kind = "switch"
    extra_fields = ["label", "style", "to_render"]
    defaults = {"label": "switch", "style": None, "to_render": False}

    def initialize(self, wdata):
        super().initialize(wdata)
        if self._value is None:
            self._value = False
        if "on_change" not in wdata:
            self.on_change = None


class SelectWidget(Widget):
    widget_kind = "select"
    extra_fields = ["label", "style", "options", "to_render"]
    defaults = {"label": "select", "style": None, "options": [], "to_render": False}

    def initialize(self, wdata):
        super().initialize(wdata)
        if "on_change" not in wdata:
            self.on_change = None

class MultiSelectWidget(Widget):
    widget_kind = "multi_select"
    extra_fields = ["label", "style", "options", "to_render"]
    defaults = {"label": "select", "style": None, "options": [], "to_render": False}

    def initialize(self, wdata):
        super().initialize(wdata)
        if "on_change" not in wdata:
            self.on_change = None

class PoolSelectWidget(Widget):
    widget_kind = "pool_select"
    extra_fields = ["label", "style", "select_type", "to_render"]
    defaults = {"label": "pool select", "style": None, "select_type": "both", "to_render": False}

    def initialize(self, wdata):
        super().initialize(wdata)
        if "on_change" not in wdata:
            self.on_change = None

class TextWidget(Widget):
    widget_kind = "text"
    extra_fields = ["ellipsize", "style", "to_render"]
    defaults = {"ellipsize": True, "style": None, "to_render": False}


class DividerWidget(Widget):
    widget_kind = "divider"
    extra_fields = ["compact", "style", "to_render"]
    defaults = {"compact": False, "style": None, "to_render": False}


class JavascriptWidget(Widget):
    widget_kind = "javascript"
    extra_fields = ["style", "code", "function_name", "to_render"]
    defaults = {"style": None, "code": "", "to_render": False, "function_name": None}

    def set_code(self, function_name=None):
        if function_name is None:
            function_name = self.function_name
        if function_name is not None:
            print("in set code with function_name:", function_name)
            self.set({"function_name": function_name})

    @staticmethod
    def get_js_code(name):
        for fdict in Tile.jscript:
            if fdict["name"] == name:
                return fdict["code"]
        return None

    def set(self, widget_data):
        if "function_name" in widget_data:
            widget_data["code"] = self.get_js_code(widget_data["function_name"])
        super().set(widget_data)


class _OutputStream:
    def __init__(self, widget, channel, original):
        self.widget = widget
        self.channel = channel
        self.original = original
        self.thread = threading.get_ident()

    def __getattr__(self, name):
        return getattr(self.original, name)

    def write(self, text):
        if threading.get_ident() != self.thread:
            return self.original.write(text)
        self.widget._append(self.channel, text)
        return len(text)


def current_output():
    stream = sys.stdout
    if isinstance(stream, _OutputStream) and stream.thread == threading.get_ident():
        return stream.widget
    return None


class OutputWidget(Widget):
    """Collect text and trusted rich output, publishing once per capture block."""
    widget_kind = "output"
    defaults = {"style": None, "to_render": False}

    def initialize(self, wdata):
        super().initialize(self.preprocess_widget_data({"value": None, **wdata}))
        self._clear_pending = False
        self._captures = []

    def preprocess_widget_data(self, data):
        if "value" not in data:
            return data
        value = data["value"]
        if value is None:
            return {**data, "value": []}
        if isinstance(value, str):
            return {**data, "value": [{"kind": "stdout", "text": value}]}
        if not isinstance(value, list) or not all(
            isinstance(entry, dict) and entry.get("kind") in ("stdout", "stderr", "html")
            and isinstance(entry.get("text"), str) for entry in value
        ):
            raise TypeError("Output value must be text or a list of output entries")
        return data

    def _publish(self):
        if not self._captures and not (self.runner_type == "console" and self.runner_id is None):
            self.set({"value": self._value})

    def clear_output(self, wait=False):
        self._clear_pending = wait
        if not wait:
            self._value = []
            self._publish()

    def _append(self, kind, text):
        text = str(text)
        if not text:
            return
        entries = [] if self._clear_pending else self._value
        self._clear_pending = False
        if kind != "html" and entries and entries[-1]["kind"] == kind:
            text = entries[-1]["text"] + text
            entries = entries[:-1]
        self._value = entries + [{"kind": kind, "text": text}]
        self._publish()

    def append_stdout(self, text):
        self._append("stdout", text)

    def append_stderr(self, text):
        self._append("stderr", text)

    def append_html(self, html):
        """Render trusted HTML using the same convention as the html widget."""
        self._append("html", html)

    def append_display_data(self, obj):
        renderer = getattr(obj, "_repr_html_", None)
        html = renderer() if callable(renderer) else None
        if html is None:
            self.append_stdout(str(obj) + "\n")
        else:
            self.append_html(html)

    def __enter__(self):
        self._captures.append((sys.stdout, sys.stderr))
        sys.stdout = _OutputStream(self, "stdout", sys.stdout)
        sys.stderr = _OutputStream(self, "stderr", sys.stderr)
        return self

    def __exit__(self, exc_type, exc, tb):
        sys.stdout, sys.stderr = self._captures.pop()
        if exc is not None:
            self.append_stderr("".join(traceback.format_exception(exc_type, exc, tb)))
        else:
            self._publish()

    def capture(self, clear_output=False, wait=False):
        def decorate(func):
            @wraps(func)
            def captured(*args, **kwargs):
                with self:
                    if clear_output:
                        self.clear_output(wait=wait)
                    return func(*args, **kwargs)
            return captured
        return decorate


class RawHtmlWidget(Widget):
    widget_kind = "rawHtml"
    extra_fields = ["style", "to_render"]
    defaults = {"style": None, "to_render": False}


class IframeWidget(Widget):
    widget_kind = "iframe"
    extra_fields = ["style", "to_render"]
    defaults = {"style": None}


class Box(ContainerWidget):
    widget_kind = "box"
    extra_fields = ["style", "widgets", "direction", "title", "border", "to_render"]
    defaults = {"style": None, "widgets": [], "direction": "horizontal", "title": "",
                "border": False, "to_render": False}

class MatplotlibWidget(Widget):
    widget_kind = "matplotlib"
    extra_fields = ["style", "use_svg", "dpi", "to_render"]
    defaults = {"style": None, "use_svg": False, "dpi": 96, "to_render": False}

    _FigureCanvasAgg = None

    def _get_canvas_class(self):
        if self._FigureCanvasAgg is None:
            from matplotlib.backends.backend_agg import FigureCanvasAgg
            self._FigureCanvasAgg = FigureCanvasAgg
        return self._FigureCanvasAgg

    def initialize(self, wdata):
        from matplotlib_utilities import Figure
        from matplotlib.backends.backend_agg import FigureCanvasAgg
        super().initialize(wdata)
        alt_wdata = copy.copy(wdata)
        if "use_svg" in alt_wdata:
            del alt_wdata["use_svg"]
        if "to_render" in alt_wdata:
            del alt_wdata["to_render"]
        if "name" in alt_wdata:
            del alt_wdata["name"]
        if "style" in alt_wdata:
            del alt_wdata["style"]
        self.fig = Figure(**alt_wdata)
        if "figsize" not in wdata:
            self.size_to_tile()
        self.canvas = self._get_canvas_class()(self.fig)  # it was necessary to add this in Python 3

    def set_html(self):
        self._get_canvas_class()(self.fig)  # This does seem to be necessary or savefig won't work.
        if self.use_svg:
            img_file = io.StringIO()
            self.fig.savefig(img_file, format="svg", facecolor=self.fig.get_facecolor())
            img_file.seek(0)
            the_html = img_file.read()
        else:
            img_file = io.BytesIO()
            self.fig.savefig(img_file, format="png", dpi=self.dpi, facecolor=self.fig.get_facecolor())
            img_file.seek(0)

            b64 = base64.b64encode(img_file.read()).decode("ascii")
            the_html = f'<img src="data:image/png;base64,{b64}">'
        self.value = the_html
        return

    def size_to_tile(self):
        try:
            if Tile is not None and not type(Tile.width) == str:
                self.fig.set_size_inches(float(Tile.width) / PPI, float(Tile.height) / PPI)
        except Exception:
            log.exception("error sizing to tile")
        return

    def widget_data_dict(self):
        return {
            "value": self._value,
            "use_svg": self.use_svg,
            "style": self.style,
        }


MAX_TABLE_SIZE = 1000
INITIAL_TABLE_ROWS = 25


class TableWidget(Widget):
    widget_kind = "table"
    function_fields = Widget.function_fields + ["on_row_click", "on_header_click"]
    extra_fields = ["style", "className", "maxColumnWidth", "maxRows", "expandRows", "to_render"]
    defaults = {
        "maxColumnWidth": None,
        "maxRows": INITIAL_TABLE_ROWS,
        "expandRows": False,
        "className": "",
        "style": {},
        "to_render": False
    }

    def initialize(self, wdata):
        super().initialize(wdata)
        if self._value is None:
            self._value = []
        else:
            self._value = self.convert_data_to_dlist(self._value, max_rows=MAX_TABLE_SIZE)

    def compile_save_dict(self):
        result = {
            "value":[]
        }
        return result

    def widget_data_dict(self):
        return {
            "value": self._value[:self.maxRows],
            "expandRows": self.expandRows,
            "maxRows": self.maxRows,
            "maxColumnWidgth": self.maxColumnWidth,
            "className": self.className,
            "style": self.style,
            "availableRows": min(len(self._value), MAX_TABLE_SIZE),
            "hasRowClick": self.on_row_click is not None,
            "hasHeaderClick": self.on_header_click is not None,
        }

    def action(self, value=None):
        if not isinstance(value, dict):
            return super().action(value)

        action = value.get("action")
        if action == "row_click":
            row_index = value.get("row_index")
            if not isinstance(row_index, int) or isinstance(row_index, bool):
                return
            if row_index < 0 or row_index >= min(len(self._value), self.maxRows):
                return
            self._invoke_click_handler("on_row_click", self._value[row_index], row_index)
        elif action == "header_click":
            column_index = value.get("column_index")
            if not isinstance(column_index, int) or isinstance(column_index, bool):
                return
            column_names = list(self._value[0].keys()) if self._value else []
            if column_index < 0 or column_index >= len(column_names):
                return
            self._invoke_click_handler("on_header_click", column_names[column_index], column_index)
        else:
            super().action(value)

    def _invoke_click_handler(self, field_name, *args):
        handler_name = getattr(self, field_name, None)
        if handler_name is None:
            return

        if getattr(self, f"{field_name}_is_method", False):
            getattr(Tile, handler_name)(*args)
            self.update_exports_if_necessary()
        elif in_pseudo_tile:
            getattr(sys.modules["pseudo_tile_base"], handler_name)(*args)
        else:
            getattr(sys.modules["tile_env"], handler_name)(*args)

    def preprocess_widget_data(self, widget_data):
        if "value" in widget_data:
            widget_data["value"] = self.convert_data_to_dlist(widget_data["value"], max_rows=MAX_TABLE_SIZE)
        return widget_data

    @staticmethod
    def convert_df_to_dictlist(df, max_rows=None):
        if max_rows is not None:
            new_df = df.head(max_rows)
        else:
            new_df = df
        new_df = new_df.astype(str)
        return new_df.to_dict(orient='records')

    def convert_data_to_dlist(self, data, max_rows=100):
        if isinstance(data, _pd.DataFrame):
            dlist = self.convert_df_to_dictlist(data, max_rows)
        elif isinstance(data, list) and isinstance(data[0], dict):
            df = _pd.DataFrame(data)
            dlist = self.convert_df_to_dictlist(df, max_rows)
        elif isinstance(data, TacticDocument):
            df = data.df
            # delete column "__filenamee__" if it exists
            df = df.drop(columns=["__filename__"], errors='ignore')
            dlist = self.convert_df_to_dictlist(df, max_rows)
        elif isinstance(data, nltk.FreqDist):
            dlist = [["word", "freq"]] + data.most_common(max_rows)
        elif isinstance(data, dict):
            dlist = []
            for key, the_val in data.items():
                dlist.append({"key": key, "value": str(the_val)})
            dlist = dlist[:max_rows]
        elif isinstance(data, list):
            dlist = [{"value": str(val)} for val in data[:max_rows]]
        elif isinstance(data, _pd.Series):
            ddict = dict(data)
            dlist = []
            for n, key, the_val in enumerate(ddict.items()):
                if k > max_rows:
                    break
                dlist.append({"key": key, "value": str(the_val)})
        else:
            dlist = data
        return dlist


kind_dict = {
    "table": TableWidget,
    "slider": SliderWidget,
    "progressBar": ProgressBarWidget,
    "text": TextWidget,
    "output": OutputWidget,
    "html": RawHtmlWidget,
    "iframe": IframeWidget,
    "javascript": JavascriptWidget,
    "button": ButtonWidget,
    "switch": SwitchWidget,
    "select": SelectWidget,
    "multi_select": MultiSelectWidget,
    "pool_select": PoolSelectWidget,
    "input": InputWidget,
    "integer": IntegerWidget,
    "float": FloatWidget,
    "matplotlib": MatplotlibWidget,
    "box": Box,
    "collapse": CollapseWidget,
    "divider": DividerWidget,
}
