"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.ExportsViewer = ExportsViewer;
var _react = _interopRequireWildcard(require("react"));
var _core = require("@blueprintjs/core");
var _blueprint_react_widgets = require("./blueprint_react_widgets");
var _communication_react = require("./communication_react");
var _utilities_react = require("./utilities_react");
var _tactic_socket = require("./tactic_socket");
var _error_drawer = require("./error_drawer");
var _widgets = require("./widgets");
function _interopRequireWildcard(e, t) { if ("function" == typeof WeakMap) var r = new WeakMap(), n = new WeakMap(); return (_interopRequireWildcard = function (e, t) { if (!t && e && e.__esModule) return e; var o, i, f = { __proto__: null, default: e }; if (null === e || "object" != typeof e && "function" != typeof e) return f; if (o = t ? n : r) { if (o.has(e)) return o.get(e); o.set(e, f); } for (const t in e) "default" !== t && {}.hasOwnProperty.call(e, t) && ((i = (o = Object.defineProperty) && Object.getOwnPropertyDescriptor(e, t)) && (i.get || i.set) ? o(f, t, i) : f[t] = e[t]); return f; })(e, t); }
function TextIcon(props) {
  return /*#__PURE__*/_react.default.createElement(_react.Fragment, null, /*#__PURE__*/_react.default.createElement("span", {
    className: "bp6-icon",
    style: {
      fontWeight: 500
    }
  }, props.the_text));
}
TextIcon = /*#__PURE__*/(0, _react.memo)(TextIcon);
const export_icon_dict = {
  str: "font",
  list: "array",
  range: "array",
  dict: /*#__PURE__*/_react.default.createElement(TextIcon, {
    the_text: "{#}"
  }),
  set: /*#__PURE__*/_react.default.createElement(TextIcon, {
    the_text: "{..}"
  }),
  tuple: /*#__PURE__*/_react.default.createElement(TextIcon, {
    the_text: "(..)"
  }),
  bool: /*#__PURE__*/_react.default.createElement(TextIcon, {
    the_text: "tf"
  }),
  bytes: /*#__PURE__*/_react.default.createElement(TextIcon, {
    the_text: "b"
  }),
  NoneType: "small-cross",
  int: "numerical",
  float: "numerical",
  complex: "numerical",
  function: "function",
  TacticDocument: "th",
  DetachedTacticDocument: "th",
  TacticCollection: "database",
  DetachedTacticCollection: "database",
  DetachedTacticRow: "th-derived",
  TacticRow: "th-derived",
  ndarray: "array-numeric",
  DataFrame: /*#__PURE__*/_react.default.createElement(TextIcon, {
    the_text: "df"
  }),
  other: "cube",
  unknown: /*#__PURE__*/_react.default.createElement(TextIcon, {
    the_text: "?"
  })
};
function ExportButtonListButton(props) {
  function _onPressed() {
    props.buttonPress(props.fullname);
  }
  return /*#__PURE__*/_react.default.createElement(_core.Button, {
    className: "export-button",
    icon: export_icon_dict[props.type],
    onClick: _onPressed,
    key: props.fullname,
    active: props.active,
    size: "small",
    value: props.fullname,
    text: props.shortname
  });
}
ExportButtonListButton = /*#__PURE__*/(0, _react.memo)(ExportButtonListButton);
function ExportButtonList(props) {
  const top_ref = (0, _react.useRef)(null);
  const export_index_ref = (0, _react.useRef)({});
  function _buttonPress(fullname) {
    props.handleChange(fullname, export_index_ref.current[fullname].shortname, export_index_ref.current[fullname].tilename);
  }
  function _compareEntries(a, b) {
    if (a[1].toLowerCase() == b[1].toLowerCase()) return 0;
    if (b[1].toLowerCase() > a[1].toLowerCase()) return -1;
    return 1;
  }
  function create_groups() {
    let groups = [];
    let group_names = Object.keys(props.pipe_dict);
    group_names.sort();
    for (let group of group_names) {
      let group_items = [];
      let entries = props.pipe_dict[group];
      entries.sort(_compareEntries);
      for (let entry of entries) {
        let fullname = entry[0];
        let shortname = entry[1];
        let type = entry.length == 3 ? entry[2] : "unknown";
        if (!(type in export_icon_dict)) {
          type = "other";
        }
        export_index_ref.current[fullname] = {
          tilename: group,
          shortname: shortname
        };
        group_items.push(/*#__PURE__*/_react.default.createElement(ExportButtonListButton, {
          fullname: fullname,
          key: fullname,
          shortname: shortname,
          type: type,
          active: props.value == fullname,
          buttonPress: _buttonPress
        }));
      }
      if (group == "__log__") {
        groups.unshift(/*#__PURE__*/_react.default.createElement(_core.FormGroup, {
          key: group,
          inline: false,
          label: null,
          className: "export-label"
        }, /*#__PURE__*/_react.default.createElement(_core.ButtonGroup, {
          vertical: true,
          alignText: "left",
          key: group
        }, group_items)));
      } else {
        groups.push(/*#__PURE__*/_react.default.createElement(_core.FormGroup, {
          key: group,
          inline: false,
          label: group,
          className: "export-label"
        }, /*#__PURE__*/_react.default.createElement(_core.ButtonGroup, {
          vertical: true,
          alignText: "left",
          key: group
        }, group_items)));
      }
    }
    return groups;
  }
  let groups = create_groups();
  return /*#__PURE__*/_react.default.createElement("div", {
    ref: top_ref,
    style: {
      flexDirection: "column",
      display: "flex",
      minHeight: 0,
      minWidth: 0,
      verticalAlign: "top",
      height: "100%",
      position: "relative"
    },
    className: "exports-button-list contingent-scroll"
  }, groups);
}
ExportButtonList = /*#__PURE__*/(0, _react.memo)(ExportButtonList);
function ExportsViewer(props) {
  props = {
    style: {},
    ...props
  };
  const [, set_selected_export, selected_export_ref] = (0, _utilities_react.useStateAndRef)("");
  const [selected_export_tilename, set_selected_export_tilename] = (0, _react.useState)(null);
  const [key_list, set_key_list] = (0, _react.useState)(null);
  const [key_list_value, set_key_list_value] = (0, _react.useState)(null);
  const [tail_value, set_tail_value] = (0, _react.useState)("");
  const [exports_info_value, set_exports_info_value] = (0, _react.useState)(null);
  const [selected_export_short_name, set_selected_export_short_name] = (0, _react.useState)(null);
  const [show_spinner, set_show_spinner] = (0, _react.useState)(false);
  const [running, set_running] = (0, _react.useState)(false);
  const [exports_body_value, set_exports_body_value] = (0, _react.useState)("");
  const [, set_type] = (0, _react.useState)(null);
  const [pipe_dict, set_pipe_dict] = (0, _react.useState)({});
  const [isWidget, setIsWidget] = (0, _react.useState)(false);
  const [widgetKind, setWidgetKind] = (0, _react.useState)(null);
  const [widgetId, setWidgetId] = (0, _react.useState)(null);
  const [initialWidgetDdata, setInitialWidgetData] = (0, _react.useState)(null);
  const pushCallback = (0, _utilities_react.useCallbackStack)();
  const errorDrawerFuncs = (0, _react.useContext)(_error_drawer.ErrorDrawerContext);
  (0, _tactic_socket.useSocketListener)(props.tsocket, "export-viewer-message", data => {
    if (data.local_id == props.local_id) {
      let handlerDict = {
        update_exports_popup: _updateExportsList,
        display_result: _displayResult,
        showMySpinner: _showMySpinner,
        stopMySpinner: _stopMySpinner,
        startMySpinner: _startMySpinner,
        got_export_info: _gotExportInfo,
        exportViewerWidgetUpdate: data => updateWidgetData(data)
      };
      handlerDict[data["export_viewer_message"]](data);
    }
  });
  (0, _react.useEffect)(() => {
    props.setUpdate(_updateExportsList);
    _updateExportsList().then(() => {});
  }, []);
  async function _updateExportsList() {
    try {
      let data = await (0, _communication_react.postPromiseMain)(props.local_id, "get_full_pipe_dict", {
        local_id: props.local_id
      }, props.local_id);
      set_pipe_dict(data.pipe_dict);
    } catch (e) {
      errorDrawerFuncs.addFromError("Error geting pipe didct", e);
    }
  }
  function updateWidgetData(data) {
    setInitialWidgetData(data["widgetData"]);
  }
  function _displayResult(data) {
    setIsWidget(data["is_widget"]);
    if (data["is_widget"]) {
      setWidgetKind(data["widgetKind"]);
      setWidgetId(data["widgetId"]);
      setInitialWidgetData(data["widgetData"]);
    } else {
      set_exports_body_value(data["the_html"]);
    }
    set_show_spinner(false);
    set_running(false);
  }
  function _eval(e = null) {
    _showMySpinner();
    let send_data = {
      "export_name": selected_export_ref.current,
      "tail": tail_value
    };
    if (key_list) {
      send_data.key = key_list_value;
    }
    (0, _communication_react.postWithCallbackMain)(props.local_id, "evaluate_export", send_data, null, null, props.local_id);
    if (e) e.preventDefault();
  }
  function _stopMe() {
    _stopMySpinner();
    (0, _communication_react.postWithCallbackMain)(props.local_id, "stop_evaluate_export", {}, null, null, props.local_id);
  }
  function _showMySpinner() {
    set_show_spinner(true);
  }
  function _startMySpinner() {
    set_show_spinner(true);
    set_running(true);
  }
  function _stopMySpinner() {
    set_show_spinner(false);
    set_running(false);
  }
  function _gotExportInfo(data) {
    let new_key_list = null;
    let new_key_list_value = null;
    if (data.hasOwnProperty("key_list")) {
      new_key_list = data.key_list;
      if (data.hasOwnProperty("key_list_value")) {
        new_key_list_value = data.key_list_value;
      } else {
        if (new_key_list.length > 0) {
          new_key_list_value = data.key_list[0];
        }
      }
    }
    set_type(data.type);
    set_exports_info_value(data["info_string"]);
    set_tail_value("");
    set_show_spinner(false);
    set_running(false);
    set_key_list(new_key_list);
    set_key_list_value(new_key_list_value);
    pushCallback(_eval);
  }
  function _handleExportListChange(fullname, shortname, tilename, force_refresh = false) {
    if (!force_refresh && fullname == selected_export_ref.current) return;
    // set_show_spinner(true);
    set_selected_export(fullname);
    set_selected_export_tilename(tilename);
    set_selected_export_short_name(shortname);
    (0, _communication_react.postWithCallbackMain)(props.local_id, "get_export_info", {
      "export_name": fullname
    }, null, null, props.local_id);
  }
  function _handleKeyListChange(new_value) {
    set_key_list_value(new_value);
    pushCallback(_eval);
  }
  function _handleTailChange(event) {
    set_tail_value(event.target.value);
  }
  async function _sendToConsole() {
    const tail = tail_value;
    let tilename = selected_export_tilename;
    let shortname = selected_export_short_name;
    let key_string = "";
    if (!(key_list == null)) {
      key_string = `["${key_list_value}"]`;
    }
    let the_text;
    if (tilename == "__log__") {
      the_text = shortname + key_string + tail;
    } else {
      the_text = `Tiles["${tilename}"]["${shortname}"]` + key_string + tail;
    }
    try {
      await (0, _communication_react.postPromise)("host", "print_code_area_to_console", {
        "console_text": the_text,
        "user_id": window.user_id,
        "local_id": props.local_id
      }, props.local_id);
    } catch (e) {
      errorDrawerFuncs.addFromError("Error creating code area", e);
    }
  }
  let exports_body_dict = {};
  let the_widget;
  if (!isWidget) {
    exports_body_dict = {
      __html: exports_body_value
    };
  } else {
    let widgetData = initialWidgetDdata;
    if (widgetKind in _widgets.widgetDict) {
      let WidgetComponent = _widgets.widgetDict[widgetKind];
      if (widgetData == null) {
        widgetData = [];
      }
      the_widget = /*#__PURE__*/_react.default.createElement(WidgetComponent, {
        key: widgetId,
        widgetId: widgetId,
        local_id: props.local_id,
        widgetData: widgetData
      });
    } else {
      exports_body_dict = {
        __html: "<div class='exports-widget'>Unsupported widget type: " + widgetKind + "</div>"
      };
    }
  }
  let exports_class = props.console_is_shrunk ? "am-shrunk" : "not-shrunk";
  let spinner_val = running ? null : 0;
  if (props.console_is_zoomed) {
    exports_class = "am-zoomed";
  }
  let outer_style = {
    width: "100%",
    display: 'flex',
    flexDirection: 'column',
    paddingLeft: 0,
    position: "relative",
    margin: 0
  };
  if (!props.console_is_shrunk) {
    outer_style.height = "100%";
  }
  return /*#__PURE__*/_react.default.createElement(_core.Card, {
    elevation: props.console_is_shrunk ? 0 : 2,
    className: "exports-panel mr-3 " + exports_class,
    style: outer_style
  }, /*#__PURE__*/_react.default.createElement("div", {
    className: "d-flex flex-column justify-content-around",
    style: {
      flex: "1 1 0",
      position: "relative",
      minHeight: 0,
      minWidth: 0
    }
  }, /*#__PURE__*/_react.default.createElement("div", {
    className: "exports-heading d-flex flex-row justify-content-start"
  }, !show_spinner && /*#__PURE__*/_react.default.createElement(_blueprint_react_widgets.GlyphButton, {
    handleClick: _eval,
    intent: "primary",
    tooltip: "Send code to the console",
    style: {
      marginLeft: 6,
      marginTop: 2
    },
    icon: "play"
  }), show_spinner && /*#__PURE__*/_react.default.createElement(_blueprint_react_widgets.GlyphButton, {
    handleClick: _stopMe,
    intent: "danger",
    tooltip: "Send code to the console",
    style: {
      marginLeft: 6,
      marginTop: 2
    },
    icon: "stop"
  }), /*#__PURE__*/_react.default.createElement(_blueprint_react_widgets.GlyphButton, {
    handleClick: _sendToConsole,
    intent: "primary",
    tooltip: "Send code to the console",
    style: {
      marginLeft: 6,
      marginTop: 2
    },
    icon: "circle-arrow-left"
  }), Object.keys(pipe_dict).length > 0 && /*#__PURE__*/_react.default.createElement("form", {
    onSubmit: _eval,
    className: "d-flex flex-row"
  }, /*#__PURE__*/_react.default.createElement("span", {
    className: "selected-export bottom-heading-element mr-2"
  }, selected_export_short_name), key_list && /*#__PURE__*/_react.default.createElement(_blueprint_react_widgets.SelectList, {
    option_list: key_list,
    onChange: _handleKeyListChange,
    the_value: key_list_value,
    variant: "minimal",
    fontSize: 11
  }), /*#__PURE__*/_react.default.createElement(_core.InputGroup, {
    type: "text",
    size: "small",
    onChange: _handleTailChange,
    onSubmit: _eval,
    value: tail_value,
    className: "export-tail"
  })), show_spinner && /*#__PURE__*/_react.default.createElement("div", {
    style: {
      marginTop: 7,
      marginRight: 10,
      marginLeft: 10
    }
  }, /*#__PURE__*/_react.default.createElement(_core.Spinner, {
    size: 13,
    value: spinner_val
  }))), !props.console_is_shrunk && /*#__PURE__*/_react.default.createElement("div", {
    style: {
      flex: "1 1 0",
      display: "flex",
      flexDirection: "column",
      minHeight: 0,
      minWidth: 0,
      width: "100%",
      position: "relative",
      overflow: "auto"
    }
  }, /*#__PURE__*/_react.default.createElement("div", {
    className: "d-flex flex-row",
    style: {
      flex: "1 1 0",
      minHeight: 0,
      minWidth: 0,
      width: "100%",
      position: "relative",
      overflow: "auto"
    }
  }, /*#__PURE__*/_react.default.createElement(ExportButtonList, {
    pipe_dict: pipe_dict,
    value: selected_export_ref.current,
    handleChange: _handleExportListChange
  }), /*#__PURE__*/_react.default.createElement(_core.Divider, null), isWidget ? /*#__PURE__*/_react.default.createElement("div", {
    style: {
      flex: " 1 1 0",
      height: "100%",
      minWidth: 0
    },
    className: "exports-body"
  }, the_widget) : /*#__PURE__*/_react.default.createElement("div", {
    style: {
      flex: " 1 1 0",
      height: "100%",
      overflow: "auto",
      minWidth: 0
    },
    className: "exports-body contingent-scroll",
    dangerouslySetInnerHTML: exports_body_dict
  })), /*#__PURE__*/_react.default.createElement("div", {
    className: "exports-footing d-flex flex-row justify-content-between"
  }, /*#__PURE__*/_react.default.createElement("span", {
    className: "exports-info bottom-heading-element ml-2"
  }, exports_info_value)))));
}
exports.ExportsViewer = ExportsViewer = /*#__PURE__*/(0, _react.memo)(ExportsViewer);