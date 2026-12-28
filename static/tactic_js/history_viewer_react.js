"use strict";

var _interopRequireDefault = require("@babel/runtime/helpers/interopRequireDefault");
var _extends2 = _interopRequireDefault(require("@babel/runtime/helpers/extends"));
require("../tactic_css/tactic.scss");
require("../tactic_css/themeable.scss");
var _react = _interopRequireWildcard(require("react"));
var _client = require("react-dom/client");
var _core = require("@blueprintjs/core");
var _reactCodemirrorMergeview = require("./react-codemirror-mergeview6");
var _selector_advanced = require("./selector_advanced");
var _error_drawer = require("./error_drawer");
var _toaster = require("./toaster");
var _communication_react = require("./communication_react");
var _utilities_react = require("./utilities_react");
var _blueprint_navbar = require("./blueprint_navbar");
var _menu_utilities = require("./menu_utilities");
var _tactic_socket = require("./tactic_socket");
var _settings = require("./settings");
var _modal_react = require("./modal_react");
var _sizing_tools = require("./sizing_tools");
function _interopRequireWildcard(e, t) { if ("function" == typeof WeakMap) var r = new WeakMap(), n = new WeakMap(); return (_interopRequireWildcard = function (e, t) { if (!t && e && e.__esModule) return e; var o, i, f = { __proto__: null, default: e }; if (null === e || "object" != typeof e && "function" != typeof e) return f; if (o = t ? n : r) { if (o.has(e)) return o.get(e); o.set(e, f); } for (const t in e) "default" !== t && {}.hasOwnProperty.call(e, t) && ((i = (o = Object.defineProperty) && Object.getOwnPropertyDescriptor(e, t)) && (i.get || i.set) ? o(f, t, i) : f[t] = e[t]); return f; })(e, t); }
/**
 * Tile history viewer. Historical source is parsed into the same logical
 * sections used by Tilemaker, with raw source retained as a fallback.
 */

window.global_id = "a" + (0, _utilities_react.guid)();
const STATUS_PRESENTATION = {
  changed: {
    intent: "warning",
    label: "changed"
  },
  added: {
    intent: "success",
    label: "added"
  },
  removed: {
    intent: "danger",
    label: "removed"
  },
  unchanged: {
    intent: "none",
    label: "unchanged"
  },
  unavailable: {
    intent: "none",
    label: "unavailable"
  }
};
async function history_viewer_main() {
  function gotProps(the_props) {
    const HistoryViewerAppPlus = (0, _utilities_react.withRegisterActivity)((0, _settings.withSettings)((0, _modal_react.withDialogs)((0, _error_drawer.withErrorDrawer)((0, _toaster.withStatus)(HistoryViewerApp)))));
    const domContainer = document.querySelector("#root");
    const root = (0, _client.createRoot)(domContainer);
    root.render(/*#__PURE__*/_react.default.createElement("div", {
      style: {
        display: "flex",
        flexDirection: "column",
        position: "relative",
        minHeight: 0,
        minWidth: 0,
        height: "100%",
        width: "100%"
      }
    }, /*#__PURE__*/_react.default.createElement(HistoryViewerAppPlus, (0, _extends2.default)({}, the_props, {
      controlled: false
    }))));
  }
  try {
    history_viewer_props({}, null, gotProps);
  } catch (error) {
    const fallback = `History viewer failed to load${error.message ? `: ${error.message}` : ""}`;
    (0, _client.createRoot)(document.querySelector("#root")).render(/*#__PURE__*/_react.default.createElement("pre", null, fallback));
  }
}
function history_viewer_props(data, registerDirtyMethod, finalCallback) {
  const tsocket = new _tactic_socket.TacticSocket("main", 5000, "history_viewer", window.global_id, () => {
    tsocket.attachListener("handle-callback", task_packet => {
      (0, _communication_react.handleCallback)(task_packet, window.global_id);
    });
    finalCallback({
      local_id: window.global_id,
      tsocket,
      history_list: [],
      resource_name: window.resource_name,
      registerDirtyMethod
    });
  });
}
function statusTag(status) {
  const presentation = STATUS_PRESENTATION[status] || STATUS_PRESENTATION.unchanged;
  return /*#__PURE__*/_react.default.createElement(_core.Tag, {
    minimal: true,
    intent: presentation.intent
  }, presentation.label);
}
function checkpointIdentity(checkpoint, index = 0) {
  return checkpoint.checkpoint_id || `${checkpoint.updatestring_for_sort}:${index}`;
}
function buildHistoryOptions(historyList) {
  const minuteCounts = {};
  for (const checkpoint of historyList) {
    minuteCounts[checkpoint.updatestring] = (minuteCounts[checkpoint.updatestring] || 0) + 1;
  }
  const labelCounts = {};
  return historyList.map((checkpoint, index) => {
    let label = minuteCounts[checkpoint.updatestring] > 1 ? checkpoint.updatestring_detailed || checkpoint.updatestring : checkpoint.updatestring;
    labelCounts[label] = (labelCounts[label] || 0) + 1;
    if (labelCounts[label] > 1) label = `${label} (${labelCounts[label]})`;
    return {
      checkpoint,
      id: checkpointIdentity(checkpoint, index),
      label
    };
  });
}
function HistoryNavigator({
  sections,
  selectedItemKey,
  onSelect
}) {
  const [openSections, setOpenSections] = (0, _react.useState)(() => {
    const initialState = {};
    for (const section of sections) initialState[section.id] = true;
    return initialState;
  });
  const [showChangesOnly, setShowChangesOnly] = (0, _react.useState)(false);
  function toggleSection(sectionId) {
    setOpenSections(previous => ({
      ...previous,
      [sectionId]: !previous[sectionId]
    }));
  }
  function setAllSections(isOpen) {
    const nextState = {};
    for (const section of sections) nextState[section.id] = isOpen;
    setOpenSections(nextState);
  }
  function toggleChangesOnly() {
    const nextValue = !showChangesOnly;
    setShowChangesOnly(nextValue);
    if (nextValue) {
      const selectedItem = sections.flatMap(section => section.items).find(item => item.key === selectedItemKey);
      if (selectedItem && selectedItem.status === "unchanged") {
        const firstChangedItem = sections.flatMap(section => section.items).find(item => item.status !== "unchanged");
        if (firstChangedItem) onSelect(firstChangedItem.key);
      }
    }
  }
  const visibleSections = showChangesOnly ? sections.map(section => ({
    ...section,
    items: section.items.filter(item => item.status !== "unchanged")
  })).filter(section => section.items.length > 0) : sections;
  return /*#__PURE__*/_react.default.createElement("div", {
    className: "maker-navigator",
    style: {
      height: "100%",
      overflow: "auto",
      padding: "8px 6px 16px"
    }
  }, /*#__PURE__*/_react.default.createElement(_core.ButtonGroup, {
    fill: false,
    variant: "minimal",
    style: {
      marginBottom: 8,
      display: "flex",
      justifyContent: "flex-end"
    }
  }, /*#__PURE__*/_react.default.createElement(_core.Button, {
    icon: "collapse-all",
    size: "small",
    title: "Collapse all sections",
    "aria-label": "Collapse all sections",
    onClick: () => setAllSections(false)
  }), /*#__PURE__*/_react.default.createElement(_core.Button, {
    icon: "expand-all",
    size: "small",
    title: "Expand all sections",
    "aria-label": "Expand all sections",
    onClick: () => setAllSections(true)
  }), /*#__PURE__*/_react.default.createElement(_core.Button, {
    icon: "delta",
    size: "small",
    active: showChangesOnly,
    intent: showChangesOnly ? "primary" : "none",
    "aria-pressed": showChangesOnly,
    title: "Show only changed, added, removed, or unavailable items",
    onClick: toggleChangesOnly
  }, "Changes Only")), visibleSections.map(section => {
    const isOpen = openSections[section.id] !== false;
    return /*#__PURE__*/_react.default.createElement("div", {
      key: section.id,
      className: "nav-section",
      style: {
        marginBottom: 5
      }
    }, /*#__PURE__*/_react.default.createElement(_core.Button, {
      variant: "minimal",
      className: "nav-section-button",
      icon: section.icon,
      fill: true,
      alignText: "left",
      "aria-expanded": isOpen,
      onClick: () => toggleSection(section.id)
    }, /*#__PURE__*/_react.default.createElement("span", {
      style: {
        alignItems: "center",
        display: "flex",
        fontWeight: 600,
        gap: 7,
        minWidth: 0,
        width: "100%"
      }
    }, /*#__PURE__*/_react.default.createElement("span", {
      style: {
        flexGrow: 1
      }
    }, section.title), /*#__PURE__*/_react.default.createElement("span", {
      style: {
        opacity: 0.65,
        fontSize: 11
      }
    }, section.items.length), /*#__PURE__*/_react.default.createElement(_core.Icon, {
      icon: isOpen ? "chevron-down" : "chevron-right",
      size: 12
    }))), /*#__PURE__*/_react.default.createElement(_core.Collapse, {
      isOpen: isOpen
    }, section.items.map(item => /*#__PURE__*/_react.default.createElement(_core.Button, {
      key: item.key,
      variant: "minimal",
      intent: selectedItemKey === item.key ? "primary" : "none",
      fill: true,
      alignText: "left",
      onClick: () => onSelect(item.key),
      style: {
        minHeight: 30,
        paddingLeft: 20
      }
    }, /*#__PURE__*/_react.default.createElement("span", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 6,
        minWidth: 0,
        width: "100%"
      }
    }, /*#__PURE__*/_react.default.createElement("span", {
      style: {
        overflow: "hidden",
        textOverflow: "ellipsis",
        flexGrow: 1
      }
    }, item.name), statusTag(item.status)))), section.items.length === 0 && /*#__PURE__*/_react.default.createElement("div", {
      style: {
        opacity: 0.5,
        fontSize: 12,
        padding: "2px 20px"
      }
    }, "None")));
  }), showChangesOnly && visibleSections.length === 0 && /*#__PURE__*/_react.default.createElement("div", {
    style: {
      opacity: 0.65,
      fontSize: 12,
      padding: "8px 10px"
    }
  }, "No changed items"));
}
function HistoryViewerApp(props) {
  const [historyList, setHistoryList] = (0, _react.useState)(props.history_list);
  const [selectedCheckpointId, setSelectedCheckpointId] = (0, _react.useState)("");
  const [comparison, setComparison] = (0, _react.useState)(null);
  const [selectedItemKey, setSelectedItemKey] = (0, _react.useState)(null);
  const [currentSource, setCurrentSource] = (0, _react.useState)("");
  const [historicalSource, setHistoricalSource] = (0, _react.useState)("");
  const [showRaw, setShowRaw] = (0, _react.useState)(false);
  const [initialized, setInitialized] = (0, _react.useState)(false);
  const [loadMessage, setLoadMessage] = (0, _react.useState)("");
  const requestCounter = (0, _react.useRef)(0);
  const connectionStatus = (0, _tactic_socket.useConnection)(props.tsocket, initSocket);
  const statusFuncs = (0, _react.useContext)(_toaster.StatusContext);
  const errorDrawerFuncs = (0, _react.useContext)(_error_drawer.ErrorDrawerContext);
  const dialogFuncs = (0, _react.useContext)(_modal_react.DialogContext);
  const settingsContext = (0, _react.useContext)(_settings.SettingsContext);
  (0, _react.useEffect)(() => {
    function beforeUnloadFunc() {
      (0, _communication_react.postWithCallback)("host", "end_client_session_task", {
        global_id: window.global_id,
        force_forward: true
      });
    }
    window.addEventListener("beforeunload", beforeUnloadFunc);
    initialize().then();
    return () => window.removeEventListener("beforeunload", beforeUnloadFunc);
  }, []);
  function initSocket(theSocket) {
    theSocket.attachListener("window-open", data => {
      window.open(`${$SCRIPT_ROOT}/load_temp_page/${data.the_id}`);
    });
    theSocket.attachListener("close-user-windows", data => {
      if (data.originator !== window.global_id) window.close();
    });
    theSocket.attachListener("doflashUser", _toaster.doFlash);
    theSocket.attachListener("endSession", () => dialogFuncs.showModal("EndSessionDialog", {}));
  }
  function reportError(title, error) {
    errorDrawerFuncs.addErrorDrawerEntry({
      title,
      content: error && error.message ? error.message : ""
    });
  }
  async function initialize() {
    statusFuncs.startSpinner();
    try {
      const [currentData, historyData] = await Promise.all([(0, _communication_react.postPromise)("host", "get_tile_content_task", {
        tile_module_name: props.resource_name
      }), (0, _communication_react.postPromise)("host", "get_checkpoint_dates_task", {
        module_name: props.resource_name
      })]);
      const checkpoints = historyData.checkpoints || [];
      setHistoryList(checkpoints);
      setCurrentSource(currentData.tile_content);
      if (checkpoints.length === 0) {
        setLoadMessage("No saved history is available for this tile.");
        setInitialized(true);
        return;
      }
      setSelectedCheckpointId(checkpointIdentity(checkpoints[0], 0));
      await loadCheckpoint(checkpoints[0], currentData);
    } catch (error) {
      setLoadMessage(error && error.message ? error.message : "No saved history is available for this tile.");
      reportError("Error loading tile history", error);
    } finally {
      setInitialized(true);
      statusFuncs.stopSpinner();
    }
  }
  async function loadCheckpoint(checkpoint, suppliedCurrentData = null) {
    if (!checkpoint) return;
    const requestId = ++requestCounter.current;
    statusFuncs.startSpinner();
    try {
      const currentCodePromise = suppliedCurrentData == null ? (0, _communication_react.postPromise)("host", "get_tile_content_task", {
        tile_module_name: props.resource_name
      }) : Promise.resolve(suppliedCurrentData);
      const [currentData, checkpointData] = await Promise.all([currentCodePromise, (0, _communication_react.postPromise)("host", "get_checkpoint_code_task", {
        module_name: props.resource_name,
        checkpoint_id: checkpoint.checkpoint_id,
        updatestring_for_sort: checkpoint.updatestring_for_sort
      })]);
      if (requestId !== requestCounter.current) return;
      const currentCode = currentData.tile_content;
      const oldCode = checkpointData.module_code;
      setCurrentSource(currentCode);
      setHistoricalSource(oldCode);
      setLoadMessage("");
      try {
        const parsed = await (0, _communication_react.postPromise)("module_viewer", "parse_tile_history_versions", {
          current_code: currentCode,
          historical_code: oldCode,
          current_metadata: currentData.metadata,
          historical_metadata: checkpointData.metadata,
          historical_metadata_available: checkpointData.metadata_available
        });
        if (requestId !== requestCounter.current) return;
        setComparison(parsed.comparison);
        setShowRaw(false);
        const allItems = parsed.comparison.sections.flatMap(section => section.items);
        const firstItem = allItems.find(item => ["changed", "added", "removed"].includes(item.status)) || allItems.find(item => item.status === "unavailable") || allItems[0];
        setSelectedItemKey(firstItem ? firstItem.key : null);
      } catch (parseError) {
        if (requestId !== requestCounter.current) return;
        setComparison(null);
        setShowRaw(true);
        setLoadMessage("This version could not be parsed as a Tilemaker tile. Showing its raw source instead.");
        reportError("Could not build structured tile history", parseError);
      }
    } catch (error) {
      if (requestId === requestCounter.current) {
        setLoadMessage("The selected checkpoint could not be loaded.");
        reportError("Error getting checkpoint", error);
      }
    } finally {
      if (requestId === requestCounter.current) statusFuncs.stopSpinner();
    }
  }
  async function handleSelectChange(value) {
    if (!value) return;
    const option = historyOptions.find(item => item.label === value);
    if (!option) return;
    setSelectedCheckpointId(option.id);
    await loadCheckpoint(option.checkpoint);
  }
  async function restoreSelectedCheckpoint() {
    if (!historicalSource || historicalSource === currentSource) return;
    const shouldRestore = window.confirm(`Restore ${props.resource_name} from ${selectedLabel}? The current version will be checkpointed first.`);
    if (!shouldRestore) return;
    statusFuncs.startSpinner();
    try {
      await (0, _communication_react.postPromise)("host", "checkpoint_module_task", {
        module_name: props.resource_name,
        message: `Automatic checkpoint before restoring ${selectedLabel}`
      });
      await (0, _communication_react.postPromise)("host", "update_from_left_task", {
        module_name: props.resource_name,
        module_code: historicalSource
      });
      const historyData = await (0, _communication_react.postPromise)("host", "get_checkpoint_dates_task", {
        module_name: props.resource_name
      });
      setHistoryList(historyData.checkpoints || []);
      const checkpoint = (historyData.checkpoints || []).find((item, index) => checkpointIdentity(item, index) === selectedCheckpointId);
      if (checkpoint) await loadCheckpoint(checkpoint);
      statusFuncs.statusMessage("Checkpoint restored");
    } catch (error) {
      reportError("Error restoring checkpoint", error);
    } finally {
      statusFuncs.stopSpinner();
    }
  }
  const selectedItem = (0, _react.useMemo)(() => {
    if (!comparison || !selectedItemKey) return null;
    for (const section of comparison.sections) {
      const found = section.items.find(item => item.key === selectedItemKey);
      if (found) return found;
    }
    return null;
  }, [comparison, selectedItemKey]);
  const historyOptions = (0, _react.useMemo)(() => buildHistoryOptions(historyList), [historyList]);
  const optionList = historyOptions.map(item => item.label);
  const selectedOption = historyOptions.find(item => item.id === selectedCheckpointId);
  const selectedCheckpoint = selectedOption ? selectedOption.checkpoint : null;
  const selectedLabel = selectedOption ? selectedOption.label : "";
  const selectedMessage = selectedCheckpoint && selectedCheckpoint.message ? selectedCheckpoint.message.trim() : "";
  const menuSpecs = {
    History: [{
      name_text: "Restore selected checkpoint",
      icon_name: "history",
      click_handler: restoreSelectedCheckpoint
    }, {
      name_text: showRaw ? "Show structured comparison" : "Show raw source",
      icon_name: showRaw ? "diagram-tree" : "code",
      click_handler: () => setShowRaw(!showRaw)
    }]
  };
  const disabledMenuItems = [];
  const canRestore = Boolean(historicalSource) && historicalSource !== currentSource;
  if (!canRestore) disabledMenuItems.push("Restore selected checkpoint");
  if (!comparison) {
    disabledMenuItems.push(showRaw ? "Show structured comparison" : "Show raw source");
  }
  const outerClass = `merge-viewer-outer history-viewer-outer ${settingsContext.isDark() ? "bp6-dark" : "light-theme"}`;
  const editorItem = showRaw ? {
    key: "raw-source",
    name: "Raw tile source",
    status: currentSource === historicalSource ? "unchanged" : "changed",
    mode: "python",
    current_text: currentSource,
    historical_text: historicalSource
  } : selectedItem;
  return /*#__PURE__*/_react.default.createElement(_react.Fragment, null, !props.controlled && /*#__PURE__*/_react.default.createElement(_blueprint_navbar.TacticNavbar, {
    is_authenticated: window.is_authenticated,
    selected: null,
    show_api_links: true,
    user_name: window.username
  }), /*#__PURE__*/_react.default.createElement("div", {
    className: outerClass,
    style: {
      width: `calc(100% - ${_sizing_tools.ICON_BAR_WIDTH}px)`,
      flexGrow: 1,
      minHeight: 0,
      display: "flex",
      flexDirection: "column",
      position: "relative"
    }
  }, /*#__PURE__*/_react.default.createElement(_menu_utilities.TacticMenubar, {
    menu_specs: menuSpecs,
    disabled_items: disabledMenuItems,
    connection_status: connectionStatus,
    showIconBar: true,
    showErrorDrawerButton: true,
    showMetadataDrawerButton: false,
    showAssistantDrawerButton: true,
    showSettingsDrawerButton: true,
    showPoolDrawerButton: true,
    showRefresh: false,
    showClose: false,
    resource_name: props.resource_name,
    controlled: false
  }), /*#__PURE__*/_react.default.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "flex-end",
      alignItems: "center",
      gap: 10,
      padding: "7px 14px",
      borderBottom: "1px solid rgba(128, 128, 128, .3)"
    }
  }, selectedCheckpoint && /*#__PURE__*/_react.default.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      flex: "1 1 0",
      minWidth: 0
    }
  }, /*#__PURE__*/_react.default.createElement(_core.Tag, {
    minimal: true,
    intent: selectedCheckpoint.is_checkpoint ? "primary" : "none"
  }, selectedCheckpoint.is_checkpoint ? "Checkpoint" : "Automatic save"), /*#__PURE__*/_react.default.createElement("span", {
    title: selectedMessage,
    style: {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      opacity: selectedMessage ? 1 : 0.6
    }
  }, selectedMessage || (selectedCheckpoint.is_checkpoint ? "No commit message" : "Saved automatically"))), /*#__PURE__*/_react.default.createElement(_selector_advanced.BpSelect, {
    options: optionList,
    onChange: handleSelectChange,
    buttonIcon: "history",
    value: selectedLabel
  }), /*#__PURE__*/_react.default.createElement(_core.ButtonGroup, null, /*#__PURE__*/_react.default.createElement(_core.Button, {
    icon: showRaw ? "diagram-tree" : "code",
    disabled: !comparison,
    onClick: () => setShowRaw(!showRaw)
  }, showRaw ? "Structured" : "Raw source"), /*#__PURE__*/_react.default.createElement(_core.Button, {
    icon: "history",
    intent: "warning",
    disabled: !canRestore,
    onClick: restoreSelectedCheckpoint
  }, "Restore"))), loadMessage && /*#__PURE__*/_react.default.createElement(_core.Callout, {
    intent: comparison ? "warning" : "primary",
    style: {
      margin: 10
    }
  }, loadMessage), initialized && editorItem && /*#__PURE__*/_react.default.createElement("div", {
    style: {
      display: "flex",
      flex: "1 1 0",
      minHeight: 0,
      minWidth: 0
    }
  }, !showRaw && comparison && /*#__PURE__*/_react.default.createElement("div", {
    style: {
      width: 300,
      flex: "0 0 300px",
      borderRight: "1px solid rgba(128, 128, 128, .3)",
      minHeight: 0
    }
  }, /*#__PURE__*/_react.default.createElement(HistoryNavigator, {
    sections: comparison.sections,
    selectedItemKey: selectedItemKey,
    onSelect: setSelectedItemKey
  })), /*#__PURE__*/_react.default.createElement("div", {
    style: {
      display: "flex",
      flex: "1 1 0",
      flexDirection: "column",
      minHeight: 0,
      minWidth: 0,
      padding: "0 14px 14px"
    }
  }, /*#__PURE__*/_react.default.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "center",
      gap: 8,
      padding: "8px 0 5px"
    }
  }, /*#__PURE__*/_react.default.createElement("strong", null, editorItem.name), statusTag(editorItem.status), /*#__PURE__*/_react.default.createElement("span", {
    style: {
      marginLeft: "auto",
      opacity: 0.7,
      paddingRight: 7
    }
  }, "Current"), /*#__PURE__*/_react.default.createElement("span", {
    style: {
      marginLeft: "calc(50% - 100px)",
      opacity: 0.7,
      paddingRight: 7
    }
  }, selectedLabel)), /*#__PURE__*/_react.default.createElement(_reactCodemirrorMergeview.ReactCodemirrorMergeView6, {
    key: `${editorItem.key}:${editorItem.mode}`,
    editor_content: editorItem.current_text,
    right_content: editorItem.historical_text,
    mode: editorItem.mode,
    readOnly: true
  })))));
}
HistoryViewerApp = /*#__PURE__*/(0, _react.memo)(HistoryViewerApp);
if (!window.in_context) {
  history_viewer_main().then();
}