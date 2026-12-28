"use strict";

var _interopRequireDefault = require("@babel/runtime/helpers/interopRequireDefault");
Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.TileComponent = TileComponent;
var _extends2 = _interopRequireDefault(require("@babel/runtime/helpers/extends"));
var _react = _interopRequireWildcard(require("react"));
var _core = require("@blueprintjs/core");
var _lodash = _interopRequireDefault(require("lodash"));
var _tile_form_react = require("./tile_form_react");
var _blueprint_react_widgets = require("./blueprint_react_widgets");
var _drag_handle = require("./drag_handle");
var _communication_react = require("./communication_react");
var _utilities_react = require("./utilities_react");
var _error_boundary = require("./error_boundary");
var _menu_utilities = require("./menu_utilities");
var _searchable_console = require("./searchable_console");
var _modal_react = require("./modal_react");
var _error_drawer = require("./error_drawer");
var _widgets = require("./widgets");
var _memory_utilities = require("./memory_utilities");
function _interopRequireWildcard(e, t) { if ("function" == typeof WeakMap) var r = new WeakMap(), n = new WeakMap(); return (_interopRequireWildcard = function (e, t) { if (!t && e && e.__esModule) return e; var o, i, f = { __proto__: null, default: e }; if (null === e || "object" != typeof e && "function" != typeof e) return f; if (o = t ? n : r) { if (o.has(e)) return o.get(e); o.set(e, f); } for (const t in e) "default" !== t && {}.hasOwnProperty.call(e, t) && ((i = (o = Object.defineProperty) && Object.getOwnPropertyDescriptor(e, t)) && (i.get || i.set) ? o(f, t, i) : f[t] = e[t]); return f; })(e, t); }
// noinspection XmlDeprecatedElement

const using_touch = "ontouchend" in document;
const click_event = using_touch ? "touchstart" : "click";
const TILE_DISPLAY_AREA_MARGIN = 15;
const MIN_TILE_WIDTH = 150;
const MIN_TILE_HEIGHT = 100;
function SortHandle(props) {
  return /*#__PURE__*/_react.default.createElement("span", (0, _extends2.default)({
    className: "tile-name-div"
  }, props.dragHandleProps), /*#__PURE__*/_react.default.createElement(_core.Icon, {
    icon: "drag-handle-vertical",
    size: 15
  }), props.tile_name);
}
SortHandle = /*#__PURE__*/(0, _react.memo)(SortHandle);
const menu_icons = {
  "Kill and reload": "refresh",
  "Kill, reload, and resubmit": "social-media",
  "Run me": "play",
  "Stop me": "stop",
  "Toggle console": "console",
  "Log me": "clipboard",
  "Log parameters": "th",
  "Edit my source": "edit",
  "Delete me": "trash"
};
const menu_button = /*#__PURE__*/_react.default.createElement(_core.Button, {
  variant: "minimal",
  size: "small",
  icon: "more"
});
const alt_button = () => menu_button;
function TileComponent(props) {
  props = {
    log_since: null,
    max_console_lines: 100,
    memory_usage: 0,
    memory_limit: null,
    execution_active: false,
    execution_unresponsive: false,
    execution_task_type: null,
    execution_duration_secs: 0,
    onTileResizeLive: null,
    onTileResizeStop: null,
    ...props
  };
  const my_ref = (0, _react.useRef)(null);
  const body_ref = (0, _react.useRef)(null);
  const inner_log_ref = (0, _react.useRef)(null);
  const tda_ref = (0, _react.useRef)(null);
  const log_ref = (0, _react.useRef)(null);
  const resize_start_ref = (0, _react.useRef)(null);
  const last_front_content = (0, _react.useRef)("");
  const [header_height, set_header_height] = (0, _react.useState)(34);
  const [resizing, set_resizing] = (0, _react.useState)(false);
  const [dwidth, set_dwidth] = (0, _react.useState)(0);
  const [dheight, set_dheight] = (0, _react.useState)(0);
  const pushCallback = (0, _utilities_react.useCallbackStack)();
  const dialogFuncs = (0, _react.useContext)(_modal_react.DialogContext);
  const errorDrawerFuncs = (0, _react.useContext)(_error_drawer.ErrorDrawerContext);
  (0, _react.useEffect)(() => {
    executeEmbeddedScripts();
    listen_for_clicks();
  }, []);
  (0, _react.useEffect)(() => {
    if (!resizing) {
      executeEmbeddedScripts();
    }
    listen_for_clicks();
    if (props.show_log) {
      if (log_ref && log_ref.current) {
        log_ref.current.scrollTo(0, log_ref.current.scrollHeight);
      }
    }
  });
  (0, _react.useEffect)(() => {
    if (props.loading_status == "loaded") {
      _broadcastTileSize(true);
    }
  }, [props.loading_status]);
  (0, _react.useEffect)(() => {
    _broadcastTileSize();
  }, [props.tile_width, props.tile_height]);

  // Broadcasting the tile size is necessary because some tiles (notably matplotlib tiles)
  // need to know the size of the display area.
  function _broadcastTileSize(initialize = false) {
    (0, _communication_react.postWithCallback)(props.tile_id, "TileSizeChange", {
      width: tdaWidth(),
      height: tdaHeight(),
      initialize: initialize
    }, null, null, props.local_id);
  }
  function _resizeTileArea(dx, dy) {
    let hheight = $(body_ref.current).position().top;
    set_header_height(hheight);
    const new_height = Math.max(MIN_TILE_HEIGHT, props.tile_height + dy);
    const new_width = Math.max(MIN_TILE_WIDTH, props.tile_width + dx);
    let new_state = {
      tile_height: new_height,
      tile_width: new_width
    };
    props.setTileState(props.tile_id, new_state);
  }
  function executeEmbeddedScripts() {
    if (props.front_content != last_front_content.current) {
      // to avoid doubles of bokeh images
      last_front_content.current = props.front_content;
      let scripts = $("#" + props.tile_id + " .tile-display-area script").toArray();
      for (let script of scripts) {
        try {
          window.eval(script.text);
        } catch (e) {}
      }
    }
  }

  // function makeTablesSortable() {
  //     let tables = $("#" + props.tile_id + " table.sortable").toArray();
  //     for (let table of tables) {
  //         sorttable.makeSortable(table)
  //     }
  // }

  function tdaWidth() {
    return props.tile_width + dwidth - TILE_DISPLAY_AREA_MARGIN * 2;
  }
  function tdaHeight() {
    return props.tile_height + dheight - header_height - TILE_DISPLAY_AREA_MARGIN * 2;
  }

  // function _executeJavascript() {
  //     try {
  //         if (!javascript_error_ref.current) {
  //             let selector = "[id='" + props.tile_id + "'] .jscript-target";
  //             eval(props.javascript_code)(selector, tdaWidth(), tdaHeight(), props.javascript_arg_dict, resizing)
  //         }
  //     } catch (err) {
  //         javascript_error_ref.current = true;
  //         errorDrawerFuncs.addErrorDrawerEntry({
  //             title: "Error evaluating javascript",
  //             content: err.message
  //         });
  //     }
  // }

  function _toggleTileLog() {
    props.setTileState(props.tile_id, {
      show_log: !props.show_log,
      show_form: false
    });
  }
  function _toggleShrunk() {
    props.setTileValue(props.tile_id, "shrunk", !props.shrunk);
  }
  async function _closeTile() {
    try {
      await dialogFuncs.showModalPromise("ConfirmDialog", {
        title: "Delete Tile",
        text_body: `Delete tile ${props.tile_name}`,
        cancel_text: "do nothing",
        submit_text: "delete",
        handleClose: dialogFuncs.hideModal
      });
      props.handleClose(props.tile_id);
    } catch (e) {
      if (e != "canceled") {
        errorDrawerFuncs.addFromError(`Error closing tile`, e);
      }
    }
  }
  function _standard_click_data() {
    return {
      tile_id: props.tile_id,
      local_id: props.local_id,
      doc_name: props.current_doc_name,
      active_row_id: props.selected_row
    };
  }
  async function _updateOptionValue(option_name, value, callback = null) {
    const data_dict = {
      tile_id: props.tile_id,
      option_name: option_name,
      value: value
    };
    try {
      let data = await (0, _communication_react.postPromise)(props.tile_id, "_update_single_option", data_dict);
      if (data && "form_data" in data) {
        props.setTileValue(props.tile_id, "form_data", data.form_data, callback);
      }
    } catch (e) {
      errorDrawerFuncs.addFromError("Error updating option value", e);
    }
  }
  function _toggleBack() {
    props.setTileState(props.tile_id, {
      show_log: false,
      show_form: !props.show_form
    });
  }
  function _showTileBack() {
    props.setTileState(props.tile_id, {
      show_log: false,
      show_form: true
    });
  }
  function _handleSubmitOptions() {
    props.setTileState(props.tile_id, {
      show_form: false,
      show_spinner: true
    });
    let data = {};
    for (let opt of props.form_data) {
      data[opt.name] = opt["starting_value"];
    }
    data.tile_id = props.tile_id;
    props.broadcast_event("UpdateOptions", data);
  }
  function _startSpinner() {
    props.setTileValue(props.tile_id, "show_spinner", true);
  }
  function _stopSpinner() {
    props.setTileValue(props.tile_id, "show_spinner", false);
  }
  function _displayFormContent(data) {
    props.setTileValue(props.tile_id, "form_data", data.form_data);
  }
  async function spin_and_refresh() {
    _startSpinner();
    await (0, _communication_react.postPromise)(props.tile_id, "RefreshTile", {}, props.local_id);
    _stopSpinner();
  }
  async function _reloadTile(resubmit = false) {
    const data_dict = {
      "tile_id": props.tile_id,
      "tile_name": props.tile_name
    };
    try {
      _startSpinner();
      let data = await (0, _communication_react.postPromiseMain)(props.local_id, "reload_tile", data_dict, props.local_id);
      if (!data.success) {
        errorDrawerFuncs.addErrorDrawerEntry({
          title: `Error reloading tile`,
          content: data.message || "Unknown error"
        });
        return;
      }
      if (data.form_data) {
        _displayFormContent(data);
      }
      props.setTileValue(props.tile_id, "source_changed", false);
      if (data["options_changed"] || !resubmit) {
        _stopSpinner();
        _showTileBack();
      } else {
        await spin_and_refresh();
      }
    } catch (e) {
      _stopSpinner();
      errorDrawerFuncs.addFromError("Error reloading tile", e);
    }
  }
  function listen_for_clicks() {
    let selector = `#${props.tile_id} .raw-html-widget`;
    $(selector).off();
    $(selector).on(click_event, '.element-clickable', function (e) {
      let data_dict = _standard_click_data();
      const dset = e.target.dataset;
      data_dict.dataset = {};
      for (let key in dset) {
        if (!dset.hasOwnProperty(key)) continue;
        data_dict.dataset[key] = dset[key];
      }
      (0, _communication_react.postWithCallback)(props.tile_id, "TileElementClick", data_dict, null, null, props.local_id);
      e.stopPropagation();
    });
    $(selector).on(click_event, '.word-clickable', function () {
      let data_dict = _standard_click_data();
      const s = window.getSelection();
      const range = s.getRangeAt(0);
      const node = s.anchorNode;
      while (range.toString().indexOf(' ') !== 0 && range.startOffset !== 0) {
        range.setStart(node, range.startOffset - 1);
      }
      const nlen = node.textContent.length;
      if (range.startOffset !== 0) {
        range.setStart(node, range.startOffset + 1);
      }
      do {
        range.setEnd(node, range.endOffset + 1);
      } while (range.toString().indexOf(' ') == -1 && range.toString().trim() !== '' && range.endOffset < nlen);
      data_dict.clicked_text = range.toString().trim();
      (0, _communication_react.postWithCallback)(props.tile_id, "TileWordClick", data_dict, null, null, props.local_id);
    });
    $(selector).on(click_event, '.cell-clickable', function () {
      let data_dict = _standard_click_data();
      data_dict.clicked_cell = $(this).text();
      (0, _communication_react.postWithCallback)(props.tile_id, "TileCellClick", data_dict, null, null, props.local_id);
    });
    $(selector).on(click_event, '.row-clickable', function () {
      let data_dict = _standard_click_data();
      const cells = $(this).children();
      const row_vals = [];
      cells.each(function () {
        row_vals.push($(this).text());
      });
      data_dict["clicked_row"] = row_vals;
      (0, _communication_react.postWithCallback)(props.tile_id, "TileRowClick", data_dict, null, null, props.local_id);
    });
    $(selector).on(click_event, 'button', function (e) {
      let data_dict = _standard_click_data();
      data_dict["button_value"] = e.target.value;
      (0, _communication_react.postWithCallback)(props.tile_id, "TileButtonClick", data_dict, null, null, props.local_id);
    });
    $(selector).on('submit', 'form', function (e) {
      let data_dict = _standard_click_data();
      const form_data = {};
      let the_form = e.target;
      for (let i = 0; i < the_form.length; i += 1) {
        form_data[the_form[i]["name"]] = the_form[i]["value"];
      }
      data_dict["form_data"] = form_data;
      (0, _communication_react.postWithCallback)(props.tile_id, "TileFormSubmit", data_dict, null, null, props.local_id);
      return false;
    });
    $(selector).on("change", 'select', function (e) {
      let data_dict = _standard_click_data();
      data_dict.select_value = e.target.value;
      data_dict.select_name = e.target.name;
      (0, _communication_react.postWithCallback)(props.tile_id, "SelectChange", data_dict, null, null, props.local_id);
    });
    $(selector).on('change', 'textarea', function (e) {
      let data_dict = _standard_click_data();
      data_dict["text_value"] = e.target.value;
      (0, _communication_react.postWithCallback)(props.tile_id, "TileTextAreaChange", data_dict, null, null, props.local_id);
    });
  }
  function logText() {
    (0, _communication_react.postWithCallback)(props.tile_id, "LogTile", {}, null, null, props.local_id);
  }
  function _stopMe() {
    (0, _communication_react.postWithCallback)("kill_" + props.tile_id, "StopMe", {}, null);
  }
  async function _editMe() {
    if (!window.in_context) {
      window.blur();
      try {
        let data = await (0, _communication_react.postPromise)("host", "go_to_module_viewer_if_exists", {
          user_id: window.user_id,
          tile_type: props.tile_type,
          line_number: 0
        }, props.local_id);
        window.open("", data["window_name"]);
      } catch (e) {
        window.open($SCRIPT_ROOT + "/view_location_in_creator/" + props.tile_type + "/" + "0");
      }
    } else {
      props.goToModule(props.tile_type, 0);
    }
  }
  function _logMe() {
    logText(props.front_content);
  }
  function _logParams() {
    const data_dict = {};
    data_dict["local_id"] = props.local_id;
    data_dict["tile_id"] = props.tile_id;
    data_dict["tile_name"] = props.tile_name;
    (0, _communication_react.postWithCallback)(props.tile_id, "LogParams", data_dict, null, null, props.local_id);
  }
  function _startResize(e) {
    props.onTileResizeStart?.();
    set_resizing(true);
    set_dwidth(0);
    set_dheight(0);
  }
  function _onResize(e, ui, x, y, dx, dy) {
    set_dwidth(dx);
    set_dheight(dy);
    props.onTileResizeLive?.(props.tile_id, {
      width: Math.max(MIN_TILE_WIDTH, props.tile_width + dx),
      height: Math.max(MIN_TILE_HEIGHT, props.tile_height + dy)
    });
  }
  function _stopResize(e, ui, x, y, dx, dy) {
    set_resizing(false);
    set_dwidth(0);
    set_dheight(0);
    const width = Math.max(MIN_TILE_WIDTH, props.tile_width + dx);
    const height = Math.max(MIN_TILE_HEIGHT, props.tile_height + dy);
    if (props.layout_mode === "grid") {
      props.onTileResizeStop?.(props.tile_id, {
        width,
        height
      });
    } else {
      pushCallback(() => {
        _resizeTileArea(dx, dy);
      });
    }
  }
  let show_front = !props.show_form && !props.show_log;
  let outputWidgets = props.front_content.map((outputDict, idx) => {
    let widgetKind = outputDict["widgetKind"];
    let widgetId = outputDict["widgetId"];
    let widgetData = outputDict["widgetData"];
    let the_widget;
    if (widgetKind in _widgets.widgetDict) {
      let WidgetComponent = _widgets.widgetDict[widgetKind];
      the_widget = /*#__PURE__*/_react.default.createElement(WidgetComponent, {
        key: widgetId,
        widgetId: widgetId,
        local_id: props.local_id,
        console_id: null,
        tile_id: props.tile_id,
        row: idx,
        dispatch: null,
        tileWidth: tdaWidth(),
        tileHeight: tdaHeight(),
        resizing: resizing,
        widgetDict: _widgets.widgetDict,
        widgetData: widgetData,
        tsocket: props.tsocket
      });
    } else {
      let WidgetComponent = _widgets.widgetDict["text"];
      the_widget = /*#__PURE__*/_react.default.createElement(WidgetComponent, {
        key: widgetId,
        widgetId: widgetId,
        local_id: props.local_id,
        row: idx,
        tile_id: props.tile_id,
        console_id: null,
        dispatch: null,
        resizing: resizing,
        widgetData: `Widget kind not found ${widgetId}, ${widgetKind} ${widgetData}`
      });
    }
    return the_widget;
  });
  let draghandle_position_dict = {
    position: "absolute",
    bottom: 2,
    right: 1
  };
  let tile_menu_options = {
    "Run me": _handleSubmitOptions,
    "Stop me": _stopMe,
    "divider99": "divider",
    "Kill and reload": async () => {
      await _reloadTile(false);
    },
    "Kill, reload, and resubmit": async () => {
      await _reloadTile(true);
    },
    "divider0": "divider",
    "Toggle console": _toggleTileLog,
    "divider1": "divider",
    "Log me": _logMe,
    "Log parameters": _logParams,
    "divider2": "divider",
    "Edit my source": _editMe,
    "divider3": "divider",
    "Delete me": _closeTile
  };
  let tile_height = props.shrunk ? header_height : props.tile_height;
  let tile_log_style = {
    overflow: "auto",
    width: "100%",
    height: "100%"
  };
  let main_style = {
    width: props.tile_width + dwidth,
    height: tile_height + dheight,
    display: "flex",
    minHeight: 0,
    minWidth: 0,
    flexDirection: "column",
    position: "relative"
  };
  // if (!props.finished_loading) {
  //     main_style.opacity = .5
  // }
  return /*#__PURE__*/_react.default.createElement(_core.Card, {
    ref: my_ref,
    elevation: 2,
    style: main_style,
    className: "tile-panel",
    id: props.tile_id,
    onMouseDownCapture: props.onBringToFront
  }, /*#__PURE__*/_react.default.createElement(_error_boundary.ErrorBoundary, null, /*#__PURE__*/_react.default.createElement("div", {
    className: props.source_changed ? "tile-panel-heading tile-source-changed" : "tile-panel-heading",
    style: {
      display: "flex",
      paddingRight: 10,
      flexDirection: "row",
      justifyContent: "space-between"
    }
  }, /*#__PURE__*/_react.default.createElement("div", {
    className: "left-glyphs",
    style: {
      overflow: "hidden"
    }
  }, /*#__PURE__*/_react.default.createElement(_core.ButtonGroup, null, props.shrunk && /*#__PURE__*/_react.default.createElement(_blueprint_react_widgets.GlyphButton, {
    icon: "chevron-right",
    handleClick: _toggleShrunk
  }), !props.shrunk && /*#__PURE__*/_react.default.createElement(_blueprint_react_widgets.GlyphButton, {
    icon: "chevron-down",
    handleClick: _toggleShrunk
  }), /*#__PURE__*/_react.default.createElement(_blueprint_react_widgets.GlyphButton, {
    intent: "primary",
    handleClick: _toggleBack,
    icon: "cog"
  }), /*#__PURE__*/_react.default.createElement(SortHandle, {
    dragHandleProps: props.dragHandleProps,
    tile_name: props.tile_name
  }))), /*#__PURE__*/_react.default.createElement("div", {
    className: "right-glyphs"
  }, /*#__PURE__*/_react.default.createElement(_core.ButtonGroup, null, props.show_log && /*#__PURE__*/_react.default.createElement(_blueprint_react_widgets.GlyphButton, {
    intent: "primary",
    handleClick: _toggleTileLog,
    icon: "console"
  }), props.source_changed && !props.show_spinner && /*#__PURE__*/_react.default.createElement(_blueprint_react_widgets.GlyphButton, {
    intent: "danger",
    handleClick: async () => {
      await _reloadTile(true);
    },
    icon: "social-media"
  }), props.show_spinner && /*#__PURE__*/_react.default.createElement(_blueprint_react_widgets.GlyphButton, {
    intent: "danger",
    handleClick: _stopMe,
    icon: "stop"
  }), props.execution_unresponsive && !props.show_spinner && /*#__PURE__*/_react.default.createElement(_blueprint_react_widgets.GlyphButton, {
    intent: "danger",
    handleClick: _stopMe,
    icon: "stop"
  }), props.execution_unresponsive && /*#__PURE__*/_react.default.createElement("span", {
    className: "tile-status-indicator",
    style: {
      marginRight: 8
    }
  }, `${props.execution_task_type || "tile event"} running ${Math.round(props.execution_duration_secs)}s`), props.show_spinner && /*#__PURE__*/_react.default.createElement(_core.Spinner, {
    size: 17
  }), props.loading_status == "loaded" && /*#__PURE__*/_react.default.createElement(_memory_utilities.MemoryIndicator, {
    usage: props.memory_usage,
    limit: props.memory_limit
  }), props.loading_status != "loaded" && /*#__PURE__*/_react.default.createElement("span", {
    className: "tile-status-indicator d-flex flex-row align-items-center",
    style: {
      marginRight: 10,
      marginLeft: 5
    }
  }, props.loading_status), /*#__PURE__*/_react.default.createElement(_menu_utilities.MenuComponent, {
    option_dict: tile_menu_options,
    icon_dict: menu_icons,
    createOmniItems: false,
    item_class: "tile-menu-item",
    position: _core.PopoverPosition.BOTTOM_RIGHT,
    alt_button: alt_button
  })))), /*#__PURE__*/_react.default.createElement(_error_boundary.ErrorBoundary, null, !props.shrunk && /*#__PURE__*/_react.default.createElement("div", {
    ref: body_ref,
    style: {
      width: "100%",
      flex: "1 1 0",
      display: "flex",
      minHeight: 0,
      minWidth: 0,
      flexDirection: "column",
      padding: TILE_DISPLAY_AREA_MARGIN,
      overflow: "auto",
      position: "relative"
    },
    className: "tile-body"
  }, /*#__PURE__*/_react.default.createElement("div", {
    className: `back ${props.show_form ? "show-me" : "hide-me"}`,
    style: {
      width: "100%",
      height: "100%",
      overflow: "auto",
      position: "relative"
    }
  }, /*#__PURE__*/_react.default.createElement(_tile_form_react.TileForm, {
    options: _lodash.default.cloneDeep(props.form_data),
    tile_id: props.tile_id,
    updateValue: _updateOptionValue,
    handleSubmit: _handleSubmitOptions
  })), props.show_log && /*#__PURE__*/_react.default.createElement("div", {
    className: `tile-log-area ${props.show_log ? "show-me" : "hide-me"}`,
    style: {
      width: "100%",
      height: "100%",
      position: "relative"
    },
    ref: log_ref
  }, /*#__PURE__*/_react.default.createElement(_searchable_console.SearchableConsole, {
    local_id: props.local_id,
    container_id: props.tile_id,
    ref: inner_log_ref,
    tsocket: props.tsocket,
    outer_style: tile_log_style,
    showCommandField: true
  })), /*#__PURE__*/_react.default.createElement("div", {
    className: `tile-display-area front ${show_front ? "show-me" : "hide-me"}`,
    style: {
      width: "100%",
      position: "relative"
    },
    ref: tda_ref
  }, outputWidgets && outputWidgets.length > 0 ? outputWidgets : ""))), /*#__PURE__*/_react.default.createElement(_drag_handle.DragHandle, {
    position_dict: draghandle_position_dict,
    dragStart: _startResize,
    onDrag: _onResize,
    dragEnd: _stopResize,
    direction: "both"
  })));
}
exports.TileComponent = TileComponent = /*#__PURE__*/(0, _react.memo)(TileComponent);