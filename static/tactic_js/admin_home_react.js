"use strict";

var _interopRequireDefault = require("@babel/runtime/helpers/interopRequireDefault");
var _extends2 = _interopRequireDefault(require("@babel/runtime/helpers/extends"));
require("../tactic_css/tactic.scss");
require("../tactic_css/tactic_table.scss");
require("../tactic_css/library_home.scss");
var _react = _interopRequireWildcard(require("react"));
var _client = require("react-dom/client");
var _propTypes = _interopRequireDefault(require("prop-types"));
var _core = require("@blueprintjs/core");
var _table = require("@blueprintjs/table");
var _tactic_socket = require("./tactic_socket");
var _toaster = require("./toaster");
var _blueprint_navbar = require("./blueprint_navbar");
var _communication_react = require("./communication_react");
var _modal_react = require("./modal_react");
var _administer_pane = require("./administer_pane");
var _sizing_tools = require("./sizing_tools");
var _resource_viewer_context = require("./resource_viewer_context");
var _error_drawer = require("./error_drawer");
var _utilities_react = require("./utilities_react");
var _library_menubars = require("./library_menubars");
var _settings = require("./settings");
function _interopRequireWildcard(e, t) { if ("function" == typeof WeakMap) var r = new WeakMap(), n = new WeakMap(); return (_interopRequireWildcard = function (e, t) { if (!t && e && e.__esModule) return e; var o, i, f = { __proto__: null, default: e }; if (null === e || "object" != typeof e && "function" != typeof e) return f; if (o = t ? n : r) { if (o.has(e)) return o.get(e); o.set(e, f); } for (const t in e) "default" !== t && {}.hasOwnProperty.call(e, t) && ((i = (o = Object.defineProperty) && Object.getOwnPropertyDescriptor(e, t)) && (i.get || i.set) ? o(f, t, i) : f[t] = e[t]); return f; })(e, t); }
window.global_id = "a" + (0, _utilities_react.guid)(); // I don't know why pycharm doesn't like this

let tsocket;
function _administer_home_main() {
  tsocket = new _tactic_socket.TacticSocket("main", 5000, "admin", window.global_id, async () => {
    tsocket.attachListener('handle-callback', task_packet => {
      (0, _communication_react.handleCallback)(task_packet, window.global_id);
    });
    let AdministerHomeAppPlus = (0, _utilities_react.withRegisterActivity)((0, _settings.withSettings)((0, _modal_react.withDialogs)((0, _error_drawer.withErrorDrawer)((0, _toaster.withStatus)(AdministerHomeApp)))));
    const domContainer = document.querySelector('#library-home-root');
    const root = (0, _client.createRoot)(domContainer);
    root.render(/*#__PURE__*/_react.default.createElement(AdministerHomeAppPlus, {
      tsocket: tsocket
    }));
  });
}
const res_types = ["container", "tile_container", "service_container", "client_session", "user"];
const col_names = {
  container: ["Id", "Other_name", "Name", "Image", "Owner", "Status", "Uptime"],
  tile_container: ["Id", "parent", "project_name", "tile_name", "status", "uptime", "last_heartbeat", "memory_usage_mb"],
  service_container: ["Id", "created", "healthStatus"],
  client_session: ["Id", "username", "last_interaction"],
  user: ["_id", "username", "full_name", "last_login", "email", "alt_id", "status"]
};
function NamesToDict(acc, item) {
  acc[item] = "";
  return acc;
}
const LOG_LEVELS = ["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"];
let initial_pane_states = {};
for (let res_type of res_types) {
  initial_pane_states[res_type] = {
    left_width_fraction: .65,
    selected_resource: col_names[res_type].reduce(NamesToDict, {}),
    tag_button_state: {
      expanded_tags: [],
      active_tag: "all",
      tree: []
    },
    console_text: "",
    search_from_field: false,
    search_from_tag: false,
    sort_field: "updated",
    sorting_field: "updated_for_sort",
    sort_direction: "descending",
    multi_select: false,
    list_of_selected: [],
    search_string: "",
    search_inside: false,
    search_metadata: false,
    selectedRegions: [_table.Regions.row(0)]
  };
}
function AdministerHomeApp(props) {
  const [selected_tab_id, set_selected_tab_id] = (0, _react.useState)();
  const [, set_pane_states, pane_states_ref] = (0, _utilities_react.useStateAndRef)(initial_pane_states);
  const settingsContext = (0, _react.useContext)(_settings.SettingsContext);
  const statusFuncs = (0, _react.useContext)(_toaster.StatusContext);
  const top_ref = (0, _react.useRef)(null);
  const pushCallback = (0, _utilities_react.useCallbackStack)();
  const dialogFuncs = (0, _react.useContext)(_modal_react.DialogContext);
  (0, _tactic_socket.useListeners)(props.tsocket, initSocket);
  (0, _react.useEffect)(() => {
    statusFuncs.stopSpinner();
  }, []);
  (0, _react.useEffect)(() => {
    // for mount
    window.addEventListener("beforeunload", function (e) {
      e.preventDefault();
      (0, _communication_react.postWithCallback)("host", "end_client_session_task", {
        global_id: window.global_id,
        force_forward: true
      });
      tsocket.disconnect();
    });
  }, []);
  function initSocket(theSocket) {
    theSocket.attachListener("window-open", data => window.open(`${$SCRIPT_ROOT}/load_temp_page/${data["the_id"]}`));
    theSocket.attachListener('close-user-windows', data => {
      if (!(data["originator"] == window.global_id)) {
        window.close();
      }
    });
    theSocket.attachListener('doflashUser', _toaster.doFlash);
    theSocket.attachListener("endSession", function () {
      dialogFuncs.showModal("EndSessionDialog", {});
    });
  }
  function _updatePaneState(res_type, state_update, callback = null) {
    let old_state = Object.assign({}, pane_states_ref.current[res_type]);
    let new_pane_states = Object.assign({}, pane_states_ref.current);
    new_pane_states[res_type] = Object.assign(old_state, state_update);
    set_pane_states(new_pane_states);
    pushCallback(callback);
  }
  function _updatePaneStatePromise(res_type, state_update) {
    return new Promise(resolve => {
      _updatePaneState(res_type, state_update, resolve);
    });
  }
  function _handleTabChange(newTabId) {
    set_selected_tab_id(newTabId);
  }
  function getIconColor(paneId) {
    return paneId == selected_tab_id ? "white" : "#CED9E0";
  }
  let container_pane = /*#__PURE__*/_react.default.createElement(_administer_pane.AdminPane, (0, _extends2.default)({}, props, {
    res_type: "container",
    allow_search_inside: false,
    allow_search_metadata: false,
    MenubarClass: ContainerMenubar,
    updatePaneState: _updatePaneState,
    updatePaneStatePromise: _updatePaneStatePromise
  }, pane_states_ref.current["container"], {
    tsocket: tsocket,
    extraControls: /*#__PURE__*/_react.default.createElement(AWSControls, null),
    columns: col_names.container,
    id_field: "Id"
  }));
  let tile_container_pane = /*#__PURE__*/_react.default.createElement(_administer_pane.AdminPane, (0, _extends2.default)({}, props, {
    res_type: "tile_container",
    allow_search_inside: false,
    allow_search_metadata: false,
    MenubarClass: ContainerMenubar,
    updatePaneState: _updatePaneState,
    updatePaneStatePromise: _updatePaneStatePromise
  }, pane_states_ref.current["tile_container"], {
    tsocket: tsocket,
    extraControls: null,
    columns: col_names.tile_container,
    id_field: "Id"
  }));
  let service_container_pane = null;
  if (window.on_aws) {
    service_container_pane = /*#__PURE__*/_react.default.createElement(_administer_pane.AdminPane, (0, _extends2.default)({}, props, {
      res_type: "service_container",
      allow_search_inside: false,
      allow_search_metadata: false,
      MenubarClass: ContainerMenubar,
      updatePaneState: _updatePaneState,
      updatePaneStatePromise: _updatePaneStatePromise
    }, pane_states_ref.current["service_container"], {
      tsocket: tsocket,
      extraControls: null,
      columns: col_names.service_container,
      id_field: "_id"
    }));
  }
  let client_session_pane = /*#__PURE__*/_react.default.createElement(_administer_pane.AdminPane, (0, _extends2.default)({}, props, {
    res_type: "client_session",
    allow_search_inside: false,
    allow_search_metadata: false,
    MenubarClass: ContainerMenubar,
    updatePaneState: _updatePaneState,
    updatePaneStatePromise: _updatePaneStatePromise
  }, pane_states_ref.current["client_session"], {
    tsocket: tsocket,
    extraControls: null,
    columns: col_names.client_session,
    id_field: "_id"
  }));
  let user_pane = /*#__PURE__*/_react.default.createElement(_administer_pane.AdminPane, (0, _extends2.default)({}, props, {
    res_type: "user",
    allow_search_inside: false,
    allow_search_metadata: false,
    MenubarClass: UserMenubar,
    updatePaneState: _updatePaneState,
    updatePaneStatePromise: _updatePaneStatePromise
  }, pane_states_ref.current["user"], {
    tsocket: tsocket,
    extraControls: null,
    columns: col_names.user,
    id_field: "_id"
  }));
  let outer_style = {
    width: `calc(100% - ${_sizing_tools.ICON_BAR_WIDTH}px)`,
    flexGrow: 1,
    display: 'flex',
    flexDirection: 'column',
    paddingLeft: 0,
    position: "relative"
  };
  let outer_class = "pane-holder admin-pane";
  if (settingsContext.isDark()) {
    outer_class = `${outer_class} bp6-dark`;
  } else {
    outer_class = `${outer_class} light-theme`;
  }
  return /*#__PURE__*/_react.default.createElement(_react.Fragment, null, /*#__PURE__*/_react.default.createElement(_blueprint_navbar.TacticNavbar, {
    is_authenticated: window.is_authenticated,
    selected: null,
    show_api_links: false,
    extra_text: "",
    user_name: window.username
  }), /*#__PURE__*/_react.default.createElement(_resource_viewer_context.ViewerContext.Provider, {
    value: {
      readOnly: false
    }
  }, /*#__PURE__*/_react.default.createElement("div", {
    className: outer_class,
    ref: top_ref,
    style: outer_style
  }, /*#__PURE__*/_react.default.createElement(_core.Tabs, {
    id: "admin-tabs",
    style: {
      marginTop: 100
    },
    selectedTabId: selected_tab_id,
    renderActiveTabPanelOnly: true,
    vertical: true,
    size: "large",
    onChange: _handleTabChange
  }, /*#__PURE__*/_react.default.createElement(_core.Tab, {
    id: "containers-pane",
    panel: container_pane
  }, /*#__PURE__*/_react.default.createElement(_core.Tooltip, {
    content: "Containers",
    position: _core.Position.RIGHT
  }, /*#__PURE__*/_react.default.createElement(_core.Icon, {
    icon: "box",
    size: 20,
    tabIndex: -1,
    color: getIconColor("collections-pane")
  }))), /*#__PURE__*/_react.default.createElement(_core.Tab, {
    id: "tile-containers-pane",
    panel: tile_container_pane
  }, /*#__PURE__*/_react.default.createElement(_core.Tooltip, {
    content: "Tiles",
    position: _core.Position.RIGHT
  }, /*#__PURE__*/_react.default.createElement(_core.Icon, {
    icon: "application",
    size: 20,
    tabIndex: -1,
    color: getIconColor("collections-pane")
  }))), window.on_aws && /*#__PURE__*/_react.default.createElement(_core.Tab, {
    id: "service-containers-pane",
    panel: service_container_pane
  }, /*#__PURE__*/_react.default.createElement(_core.Tooltip, {
    content: "Services",
    position: _core.Position.RIGHT
  }, /*#__PURE__*/_react.default.createElement(_core.Icon, {
    icon: "package",
    size: 20,
    tabIndex: -1,
    color: getIconColor("collections-pane")
  }))), /*#__PURE__*/_react.default.createElement(_core.Tab, {
    id: "clients-pane",
    panel: client_session_pane
  }, /*#__PURE__*/_react.default.createElement(_core.Tooltip, {
    content: "Client Sessions",
    position: _core.Position.RIGHT
  }, /*#__PURE__*/_react.default.createElement(_core.Icon, {
    icon: "desktop",
    size: 20,
    tabIndex: -1,
    color: getIconColor("collections-pane")
  }))), /*#__PURE__*/_react.default.createElement(_core.Tab, {
    id: "users-pane",
    panel: user_pane
  }, /*#__PURE__*/_react.default.createElement(_core.Tooltip, {
    content: "users",
    position: _core.Position.RIGHT
  }, /*#__PURE__*/_react.default.createElement(_core.Icon, {
    icon: "user",
    size: 20,
    tabIndex: -1,
    color: getIconColor("collections-pane")
  })))))));
}
AdministerHomeApp = /*#__PURE__*/(0, _react.memo)(AdministerHomeApp);
function AWSControls(props) {
  const [desiredIdle, setDesiredIdle] = (0, _react.useState)(0);
  const [numberOfQueues, setNumberOfQueues] = (0, _react.useState)(0);
  const [trueLogLevel, setTrueLogLevel] = (0, _react.useState)("");
  const [redisLogLevel, setRedisLogLevel] = (0, _react.useState)("");
  const errorDrawerFuncs = (0, _react.useContext)(_error_drawer.ErrorDrawerContext);
  async function grabDesiredIdle() {
    return (0, _communication_react.postPromise)("host", "get_desired_idle_tiles", {});
  }
  async function grabQueueCounnt() {
    return (0, _communication_react.postPromise)("host", "get_queue_count", {});
  }
  function updateQueueCount() {
    grabQueueCounnt().then(data => {
      if (data.success) {
        setNumberOfQueues(data.target_value);
      } else {
        errorDrawerFuncs.addFromError("Error getting queue count", data);
      }
    });
  }
  async function getLogLevelInfo() {
    return (0, _communication_react.postPromise)("host", "get_current_log_level", {});
  }
  function updateLogLevels() {
    getLogLevelInfo().then(data => {
      if (data.success) {
        setTrueLogLevel(data["true_level"]);
        setRedisLogLevel(data["redis_level"]);
      } else {
        errorDrawerFuncs.addFromError("Error getting log level info", data);
      }
    });
  }
  (0, _react.useEffect)(() => {
    grabDesiredIdle().then(data => {
      if (data.success) {
        setDesiredIdle(data.target_value);
      } else {
        errorDrawerFuncs.addFromError("Error getting desired idle tiles", data);
      }
    });
    updateQueueCount();
    updateLogLevels();
  }, []);
  async function postDesiredIdle(newVal) {
    let data = await (0, _communication_react.postPromise)("host", "set_desired_idle_tiles", {
      target_value: newVal
    });
    if (!data.success) {
      errorDrawerFuncs.addFromError("Error setting desired idle tiles", data);
    }
    return data.success;
  }
  async function onChange(newVal) {
    let oldVal = desiredIdle;
    if (newVal === oldVal) {
      return;
    }
    setDesiredIdle(newVal);
    let success = await postDesiredIdle(newVal);
    if (!success) {
      setDesiredIdle(oldVal);
    }
  }
  function onLogLevelSelected(newLevel) {
    if (newLevel === redisLogLevel) {
      return;
    }
    (0, _communication_react.postPromise)("host", "set_log_level_task", {
      target_level: newLevel
    }).then(data => {
      if (!data.success) {
        errorDrawerFuncs.addFromError("Error setting log level", data);
      } else {
        updateLogLevels();
      }
    });
  }
  return /*#__PURE__*/_react.default.createElement("div", {
    className: "aws-controls",
    style: {
      display: "flex",
      flexDirection: "column",
      width: 300,
      margin: 25
    }
  }, /*#__PURE__*/_react.default.createElement("h4", null, "AWS Controls"), /*#__PURE__*/_react.default.createElement("div", {
    style: {
      width: 300
    }
  }, /*#__PURE__*/_react.default.createElement(_core.Label, null, "Desired Idle Tiles: ", desiredIdle, /*#__PURE__*/_react.default.createElement(_core.Slider, {
    onChange: onChange,
    min: 0,
    max: 50,
    stepSize: 1,
    labelStepSize: 10,
    value: desiredIdle
  })), /*#__PURE__*/_react.default.createElement(_core.FormGroup, {
    label: "Number of Queues",
    className: "metadata-form_group",
    inline: true
  }, /*#__PURE__*/_react.default.createElement("span", {
    style: {
      lineHeight: "30px"
    },
    className: "bp6-ui-text metadata-field"
  }, String(numberOfQueues)), /*#__PURE__*/_react.default.createElement(_core.Button, {
    style: {
      marginLeft: 10
    },
    onClick: updateQueueCount,
    icon: "refresh"
  })), /*#__PURE__*/_react.default.createElement("div", {
    style: {
      display: "inline-flex"
    }
  }, /*#__PURE__*/_react.default.createElement("h5", {
    style: {
      marginBottom: 8
    }
  }, "LogLevel"), /*#__PURE__*/_react.default.createElement(_core.Button, {
    style: {
      marginLeft: 10
    },
    onClick: updateLogLevels,
    icon: "refresh"
  })), /*#__PURE__*/_react.default.createElement(_core.HTMLSelect, {
    options: LOG_LEVELS,
    onChange: e => {
      onLogLevelSelected(e.currentTarget.value);
    },
    value: redisLogLevel
  }), /*#__PURE__*/_react.default.createElement("div", {
    className: "bp6-ui-text metadata-field"
  }, "True: ", String(trueLogLevel)), /*#__PURE__*/_react.default.createElement("div", {
    className: "bp6-ui-text metadata-field"
  }, "Redis: ", String(redisLogLevel))));
}
function ContainerMenubar(props) {
  const statusFuncs = (0, _react.useContext)(_toaster.StatusContext);
  const errorDrawerFuncs = (0, _react.useContext)(_error_drawer.ErrorDrawerContext);
  function _doFlashStopSpinner(data) {
    statusFuncs.stopSpinner();
    (0, _toaster.doFlash)(data);
  }
  async function _clear_user_func() {
    statusFuncs.startSpinner();
    let data = await (0, _communication_react.postPromise)("host", 'clear_user_containers_task', {});
    _doFlashStopSpinner(data);
  }
  async function _reset_server_func() {
    statusFuncs.startSpinner();
    let data = await (0, _communication_react.postPromise)("host", "reset_server_task", {});
    _doFlashStopSpinner(data);
  }
  async function _destroy_container() {
    statusFuncs.startSpinner();
    let cont_id = props.selected_resource.Id;
    try {
      let data = await (0, _communication_react.postPromise)("host", 'kill_container_task', {
        cont_id
      });
      _doFlashStopSpinner(data);
      props.delete_row(cont_id);
    } catch (e) {
      errorDrawerFuncs.addFromError("Error destroying container", e);
      statusFuncs.stopSpinner();
    }
  }
  function menu_specs() {
    return {
      Danger: [{
        name_text: "Reset Host Container",
        icon_name: "reset",
        click_handler: _reset_server_func
      }, {
        name_text: "Kill All User Containers",
        icon_name: "clean",
        click_handler: _clear_user_func
      }, {
        name_text: "Kill One Container",
        icon_name: "console",
        click_handler: _destroy_container
      }]
    };
  }
  return /*#__PURE__*/_react.default.createElement(_library_menubars.LibraryMenubar, {
    menu_specs: menu_specs(),
    context_menu_items: null,
    multi_select: false,
    controlled: false,
    am_selected: false,
    refreshTab: props.refresh_func,
    closeTab: null,
    resource_name: "",
    showErrorDrawerButton: false
  });
}
ContainerMenubar.propTypes = {
  selected_resource: _propTypes.default.object,
  list_of_selected: _propTypes.default.array,
  setConsoleText: _propTypes.default.func,
  delete_row: _propTypes.default.func,
  refresh_func: _propTypes.default.func
};
ContainerMenubar = /*#__PURE__*/(0, _react.memo)(ContainerMenubar);
function UserMenubar(props) {
  const dialogFuncs = (0, _react.useContext)(_modal_react.DialogContext);
  const statusFuncs = (0, _react.useContext)(_toaster.StatusContext);
  const errorDrawerFuncs = (0, _react.useContext)(_error_drawer.ErrorDrawerContext);
  function _delete_user() {
    let true_id = props.selected_resource._id;
    let username = props.selected_resource.username;
    const confirm_text = `Are you sure that you want to delete user ${username} and all their data ?`;
    dialogFuncs.showModal("ConfirmDialog", {
      title: "Delete User",
      text_body: confirm_text,
      cancel_text: "do nothing",
      submit_text: "delete",
      handleSubmit: async () => {
        (0, _communication_react.postPromise)("host", "delete_user_task", {
          true_id
        }).then(_toaster.doFlash);
      },
      handleClose: dialogFuncs.hideModal,
      handleCancel: null
    });
  }
  async function createSeedDatabase() {
    statusFuncs.startSpinner();
    try {
      let data = await (0, _communication_react.postPromise)("host", 'create_seed_database_task', {});
      if (data["success"]) {
        (0, _toaster.doFlash)(data);
        statusFuncs.startSpinner();
      } else {
        statusFuncs.stopSpinner();
        errorDrawerFuncs.addFromError("Error creating seed database", data);
      }
    } catch (e) {
      errorDrawerFuncs.addFromError("Error creating database", e);
      statusFuncs.stopSpinner();
    }
  }
  function _create_seed_database() {
    const confirm_text = `Are you sure that you want to create the seed database?`;
    dialogFuncs.showModal("ConfirmDialog", {
      title: "Delete User",
      text_body: confirm_text,
      cancel_text: "do nothing",
      submit_text: "create",
      handleSubmit: createSeedDatabase,
      handleClose: dialogFuncs.hideModal,
      handleCancel: null
    });
  }
  async function dumpUserDatabase() {
    let user_id = props.selected_resource._id;
    statusFuncs.startSpinner();
    (0, _communication_react.postPromise)("host", "create_user_database", {
      user_id
    }).then(data => {
      (0, _toaster.doFlash)(data);
      statusFuncs.startSpinner();
    }).catch(e => {
      errorDrawerFuncs.addFromError("Error creating user database", e);
      statusFuncs.stopSpinner();
    });
  }
  function _dump_user_database() {
    let username = props.selected_resource.username;
    const confirm_text = "Do you want to dump a database for " + String(username) + "?  ";
    dialogFuncs.showModal("ConfirmDialog", {
      title: "Bump User",
      text_body: confirm_text,
      cancel_text: "do nothing",
      submit_text: "create",
      handleSubmit: dumpUserDatabase,
      handleClose: dialogFuncs.hideModal,
      handleCancel: null
    });
  }
  function _bump_user_alt_id() {
    let true_id = props.selected_resource._id;
    let username = props.selected_resource.username;
    const confirm_text = "Are you sure that you want to bump the id for user " + String(username) + "?  " + "This will effectively log them out";
    dialogFuncs.showModal("ConfirmDialog", {
      title: "Bump User",
      text_body: confirm_text,
      cancel_text: "do nothing",
      submit_text: "bump",
      handleSubmit: async () => {
        (0, _communication_react.postPromise)("host", "bump_one_alt_id_task", {
          true_id
        }).then(_toaster.doFlash);
      },
      handleClose: dialogFuncs.hideModal,
      handleCancel: null
    });
  }
  async function _toggle_status() {
    let user_id = props.selected_resource._id;
    (0, _communication_react.postPromise)("host", "toggle_user_status_task", {
      true_id: user_id
    }).then(_toaster.doFlash);
  }
  function _bump_all_alt_ids() {
    const confirm_text = "Are you sure that you want to bump all alt ids?" + "This will effectively log them out";
    dialogFuncs.showModal("ConfirmDialog", {
      title: "Bump all",
      text_body: confirm_text,
      cancel_text: "do nothing",
      submit_text: "bump",
      handleSubmit: async () => {
        (0, _communication_react.postPromise)("host", "bump_all_alt_ids_task", {}).then(_toaster.doFlash);
      },
      handleClose: dialogFuncs.hideModal,
      handleCancel: null
    });
  }

  // function _upgrade_all_users () {
  //     const confirm_text = "Are you sure that you want to upgrade all users?";
  //     showConfirmDialogReact("Bump all", confirm_text, "do nothing", "upgrade", function () {
  //         $.getJSON($SCRIPT_ROOT + '/upgrade_all_users', doFlash);
  //     });
  // }

  // function _remove_all_duplicates () {
  //     const confirm_text = "Are you sure that you want to remove all duplicates?";
  //     showConfirmDialogReact("Bump all", confirm_text, "do nothing", "remove", function () {
  //         $.getJSON($SCRIPT_ROOT + '/remove_all_duplicate_collections', doFlash);
  //     });
  // }
  //
  // function update_user_starters (event) {
  //     let user_id = props.selected_resource._id;
  //     const confirm_text = "Are you sure that you want to update starter tiles for user " + String(user_id) + "?";
  //     showConfirmDialogReact("Update User", confirm_text, "do nothing", "update", function () {
  //         $.getJSON($SCRIPT_ROOT + '/update_user_starter_tiles/' + user_id, doFlash);
  //     });
  // }
  //
  // function _migrate_user (event) {
  //     let user_id = props.selected_resource._id;
  //     const confirm_text = "Are you sure that you want to migrate user " + String(user_id) + "?";
  //     showConfirmDialogReact("Migrate User", confirm_text, "do nothing", "migrate", function () {
  //         $.getJSON($SCRIPT_ROOT + '/migrate_user/' + user_id, doFlash);
  //     });
  // }

  function _create_user() {
    window.open($SCRIPT_ROOT + '/register');
  }
  function menu_specs() {
    return {
      Manage: [{
        name_text: "Create User",
        icon_name: "new-object",
        click_handler: _create_user
      }, {
        name_text: "Toggle Status",
        icon_name: "exchange",
        click_handler: _toggle_status
      }, {
        name_text: "Delete User",
        icon_name: "delete",
        click_handler: _delete_user
      }, {
        name_text: "Bump Alt Id",
        icon_name: "reset",
        click_handler: _bump_user_alt_id
      }, {
        name_text: "Bump All Alt Ids",
        icon_name: "reset",
        click_handler: _bump_all_alt_ids
      }, {
        name_text: "Create Seed Database",
        icon_name: "database",
        click_handler: _create_seed_database
      }, {
        name_text: "Dump a User's Database",
        icon_name: "database",
        click_handler: _dump_user_database
      }]
    };
  }
  return /*#__PURE__*/_react.default.createElement(_library_menubars.LibraryMenubar, {
    menu_specs: menu_specs(),
    context_menu_items: null,
    multi_select: false,
    controlled: false,
    am_selected: false,
    refreshTab: props.refresh_func,
    closeTab: null,
    resource_name: "",
    showErrorDrawerButton: false
  });
}
UserMenubar.propTypes = {
  selected_resource: _propTypes.default.object,
  list_of_selected: _propTypes.default.array,
  setConsoleText: _propTypes.default.func,
  delete_row: _propTypes.default.func,
  refresh_func: _propTypes.default.func
};
UserMenubar = /*#__PURE__*/(0, _react.memo)(UserMenubar);
_administer_home_main();