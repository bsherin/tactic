"use strict";

var _interopRequireDefault = require("@babel/runtime/helpers/interopRequireDefault");
Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.ColumnMenu = ColumnMenu;
exports.DocumentMenu = DocumentMenu;
Object.defineProperty(exports, "MenuComponent", {
  enumerable: true,
  get: function () {
    return _menu_utilities.MenuComponent;
  }
});
exports.ProjectMenu = ProjectMenu;
exports.RowMenu = RowMenu;
exports.ViewMenu = ViewMenu;
var _react = _interopRequireWildcard(require("react"));
var _propTypes = _interopRequireDefault(require("prop-types"));
var _markdown_renderer = require("./markdown_renderer");
var _server = require("react-dom/server");
var _communication_react = require("./communication_react");
var _menu_utilities = require("./menu_utilities");
var _modal_react = require("./modal_react");
var _toaster = require("./toaster");
var _error_drawer = require("./error_drawer");
var _widgets = require("./widgets");
var _error_boundary = require("./error_boundary");
function _interopRequireWildcard(e, t) { if ("function" == typeof WeakMap) var r = new WeakMap(), n = new WeakMap(); return (_interopRequireWildcard = function (e, t) { if (!t && e && e.__esModule) return e; var o, i, f = { __proto__: null, default: e }; if (null === e || "object" != typeof e && "function" != typeof e) return f; if (o = t ? n : r) { if (o.has(e)) return o.get(e); o.set(e, f); } for (const t in e) "default" !== t && {}.hasOwnProperty.call(e, t) && ((i = (o = Object.defineProperty) && Object.getOwnPropertyDescriptor(e, t)) && (i.get || i.set) ? o(f, t, i) : f[t] = e[t]); return f; })(e, t); }
const mdi = (0, _markdown_renderer.createMarkdownRenderer)({
  highlightCode: false
});
function ProjectMenu(props) {
  props = {
    disabled_items: [],
    ...props
  };
  const dialogFuncs = (0, _react.useContext)(_modal_react.DialogContext);
  const statusFuncs = (0, _react.useContext)(_toaster.StatusContext);
  const errorDrawerFuncs = (0, _react.useContext)(_error_drawer.ErrorDrawerContext);
  let save_state;
  if (props.is_notebook) save_state = {
    console_items: props.console_items,
    show_exports_pane: props.mState.show_exports_pane,
    console_width_fraction: props.mState.console_width_fraction
  };else {
    save_state = {
      console_items: props.console_items,
      tile_list: props.tile_list,
      table_is_shrunk: props.mState.table_is_shrunk,
      horizontal_fraction: props.mState.horizontal_fraction,
      console_is_shrunk: props.mState.console_is_shrunk,
      height_fraction: props.mState.height_fraction,
      show_console_pane: props.mState.show_console_pane,
      console_is_zoomed: props.mState.console_is_zoomed,
      show_exports_pane: props.mState.show_exports_pane,
      console_width_fraction: props.mState.console_width_fraction
    };
  }
  async function _saveProjectAs() {
    statusFuncs.startSpinner();
    let data = await (0, _communication_react.postPromise)("host", "get_project_names_task", {
      "user_id": window.user_id
    }, props.local_id);
    let checkboxes = null;
    if (window.allow_heavy_saves) {
      checkboxes = [{
        checkname: "lite_save",
        checktext: "create lite save"
      }];
    }
    try {
      let dialogRes = await dialogFuncs.showModalPromise("ModalDialog", {
        title: "Save Project As",
        field_title: "New Project Name",
        default_value: "NewProject",
        existing_names: data.project_names,
        checkboxes: checkboxes,
        handleClose: dialogFuncs.hideModal
      });
      let lite_save;
      let new_name;
      let checkbox_states;
      if (window.allow_heavy_saves) {
        [new_name, checkbox_states] = dialogRes;
        lite_save = checkbox_states["lite_save"];
      } else {
        new_name = dialogRes;
        lite_save = true;
      }
      const result_dict = {
        "project_name": new_name,
        "local_id": props.local_id,
        "doc_type": "table",
        "purgetiles": true,
        "lite_save": lite_save
      };
      result_dict.interface_state = save_state;
      let data_object;
      if (props.is_notebook) {
        await (0, _communication_react.postPromiseMain)(props.local_id, "save_new_notebook_project_task", result_dict, props.local_id);
      } else {
        result_dict["purgetiles"] = true;
        await (0, _communication_react.postPromiseMain)(props.local_id, "save_new_project_task", result_dict, props.local_id);
      }
      props.setProjectName(new_name, () => {
        if (!window.in_context) {
          document.title = new_name;
        }
        statusFuncs.clearStatusMessage();
        props.updateLastSave();
        statusFuncs.stopSpinner();
        statusFuncs.statusMessage(`Saved project ${new_name}`);
      });
    } catch (e) {
      if (e != "canceled") {
        let title = "title" in e ? e.title : "Error saving project";
        errorDrawerFuncs.addFromError(title, e);
      }
      statusFuncs.clearStatusMessage();
      statusFuncs.stopSpinner();
    }
  }
  async function _saveProject(lite_save) {
    try {
      const result_dict = {
        local_id: props.local_id,
        project_name: props.project_name,
        lite_save: lite_save
      };
      result_dict.interface_state = save_state;
      statusFuncs.startSpinner();
      await (0, _communication_react.postPromiseMain)(props.local_id, "update_project_task", result_dict, props.local_id);
      props.updateLastSave();
      statusFuncs.statusMessage(`Saved project ${props.project_name}`);
      statusFuncs.stopSpinner();
    } catch (e) {
      let title = "title" in e ? e.title : "Error saving project";
      errorDrawerFuncs.addFromError(title, e);
      statusFuncs.clearStatusMessage();
      statusFuncs.stopSpinner();
    }
  }
  async function _exportAsPresentation() {
    try {
      let data = await (0, _communication_react.postPromise)("host", "get_collection_names_task", {
        "user_id": user_id
      }, props.local_id);
      let [use_dark_theme, save_as_collection, collection_name] = await dialogFuncs.showModalPromise("PresentationDialog", {
        default_value: "NewPresentation",
        existing_names: data.collection_names,
        handleClose: dialogFuncs.hideModal
      });
      var cell_list = [];
      for (let entry of props.console_items) {
        let new_entry = {};
        new_entry.type = entry.type;
        switch (entry.type) {
          case "text":
            new_entry.console_text = mdi.render(entry.console_text);
            new_entry.raw_text = entry.console_text;
            new_entry.summary_text = entry.summary_text;
            break;
          case "code":
            new_entry.console_text = entry.console_text;
            new_entry.output_text = entry.output_text;
            const container = document.getElementById(entry.unique_id);
            const target = container.querySelector(".log-code-output");
            new_entry.output_text = target ? exportStyledSubtree(target) : "";
            new_entry.summary_text = entry.summary_text;
            break;
          case "fixed":
            const fcontainer = document.getElementById(entry.unique_id);
            const ftarget = fcontainer.querySelector(".log-panel-body");
            new_entry.output_text = ftarget ? exportStyledSubtree(ftarget) : "";
            new_entry.summary_text = entry.summary_text;
            break;
          case "divider":
            new_entry.header_text = entry.header_text;
            new_entry.summary_text = "";
            break;
          case "figure":
            new_entry.image_data_str = entry.image_data_str;
            new_entry.summary_text = entry.summary_text;
            break;
          default:
            new_entry.console_text = entry.console_text;
            new_entry.summary_text = entry.summary_text;
            break;
        }
        cell_list.push(new_entry);
      }
      var result_dict = {
        "project_name": props.project_name,
        "collection_name": collection_name,
        "save_as_collection": save_as_collection,
        "use_dark_theme": use_dark_theme,
        "presentation": true,
        "local_id": props.local_id,
        "cell_list": cell_list
      };
      let data_object = await (0, _communication_react.postPromiseMain)(props.local_id, "export_as_presentation", result_dict, props.local_id);
      statusFuncs.clearStatusMessage();
      if (save_as_collection) {
        statusFuncs.statusMessage("Exported presentation");
      } else {
        window.open(`${$SCRIPT_ROOT}/load_temp_page/${data_object["temp_id"]}`);
      }
    } catch (e) {
      if (e != "canceled") {
        let title = "title" in e ? e.title : "Error exporting presentation";
        errorDrawerFuncs.addFromError(title, e);
      }
    }
  }
  function exportStyledSubtree(rootEl) {
    const BLOCKED = new Set(["height", "min-height", "max-height", "block-size", "min-block-size", "max-block-size"]);
    const clone = rootEl.cloneNode(true);
    function copyComputedStyle(src, dest) {
      let cs = window.getComputedStyle(src);
      dest.style.cssText = Array.from(cs).filter(prop => !BLOCKED.has(prop)).map(prop => `${prop}:${cs.getPropertyValue(prop)};`).join("");
      const srcKids = Array.from(src.children);
      const destKids = Array.from(dest.children);
      for (let i = 0; i < srcKids.length; i++) {
        copyComputedStyle(srcKids[i], destKids[i]);
      }
    }
    copyComputedStyle(rootEl, clone);
    return clone.outerHTML;
  }
  async function _exportAsReport() {
    try {
      let data = await (0, _communication_react.postPromise)("host", "get_collection_names_task", {
        "user_id": user_id
      }, props.local_id);
      let [collapsible, include_summaries, use_dark_theme, save_as_collection, collection_name] = await dialogFuncs.showModalPromise("ReportDialog", {
        default_value: "NewReport",
        existing_names: data.collection_names,
        handleClose: dialogFuncs.hideModal
      });
      props.dispatch({
        type: "open_all_dividers"
      });
      props.pushCallback(async () => {
        let cell_list = [];
        for (let entry of props.console_items) {
          let new_entry = {};
          new_entry.type = entry.type;
          switch (entry.type) {
            case "text":
              new_entry.console_text = mdi.render(entry.console_text);
              new_entry.raw_text = entry.console_text;
              new_entry.summary_text = entry.summary_text;
              break;
            case "code":
              new_entry.console_text = entry.console_text;
              const container = document.getElementById(entry.unique_id);
              const target = container.querySelector(".log-code-output");
              new_entry.output_text = target ? exportStyledSubtree(target) : "";
              new_entry.summary_text = entry.summary_text;
              break;
            case "fixed":
              const fcontainer = document.getElementById(entry.unique_id);
              const ftarget = fcontainer.querySelector(".log-panel-body");
              new_entry.output_text = ftarget ? exportStyledSubtree(ftarget) : "";
              new_entry.summary_text = entry.summary_text;
              break;
            case "divider":
              new_entry.header_text = entry.header_text;
              break;
            case "figure":
              new_entry.image_data_str = entry.image_data_str;
              new_entry.summary_text = entry.summary_text;
              break;
            default:
              new_entry.console_text = entry.console_text;
              new_entry.summary_text = entry.summary_text;
              break;
          }
          cell_list.push(new_entry);
        }
        var result_dict = {
          "project_name": props.project_name,
          "collection_name": collection_name,
          "save_as_collection": save_as_collection,
          "use_dark_theme": use_dark_theme,
          "collapsible": collapsible,
          "include_summaries": include_summaries,
          "local_id": props.local_id,
          "cell_list": cell_list
        };
        let data_object = await (0, _communication_react.postPromiseMain)(props.local_id, "export_as_report", result_dict, props.local_id);
        statusFuncs.clearStatusMessage();
        if (save_as_collection) {
          data_object.alert_type = "alert-success";
          data_object.timeout = 2000;
          statusFuncs.statusMessage("Exported report");
        } else {
          window.open(`${$SCRIPT_ROOT}/load_temp_page/${data_object["temp_id"]}`);
        }
      });
    } catch (e) {
      if (e != "canceled") {
        let title = "title" in e ? e.title : "Error exporting report";
        errorDrawerFuncs.addFromError(title, e);
      }
      statusFuncs.clearStatusMessage();
    }
  }
  async function _exportAsJupyter() {
    statusFuncs.startSpinner();
    try {
      let data = await (0, _communication_react.postPromise)("host", "get_project_names_task", {
        "user_id": user_id
      }, props.local_id);
      let new_name = await dialogFuncs.showModalPromise("ModalDialog", {
        title: "Export Notebook in Jupyter Format",
        field_title: "New Project Name",
        default_value: "NewJupyter",
        existing_names: data.project_names,
        checkboxes: [],
        handleClose: dialogFuncs.hideModal
      });
      var cell_list = [];
      for (let entry of props.console_items) {
        if (entry.type == "section-end") continue;
        let new_cell = {};
        if (entry.type == "divider") {
          new_cell.cell_type = "markdown";
          new_cell.source = "# " + entry.header_text;
        } else {
          new_cell.source = entry.console_text;
          new_cell.cell_type = entry.type == "code" ? "code" : "markdown";
          if (entry.type == "code") {
            new_cell.outputs = [];
          }
        }
        cell_list.push(new_cell);
      }
      const result_dict = {
        "project_name": new_name,
        "local_id": props.local_id,
        "cell_list": cell_list
      };
      let data_object = await (0, _communication_react.postPromiseMain)(props.local_id, "export_to_jupyter_notebook", result_dict, props.local_id);
      statusFuncs.statusMessage("Exported jupyter notebook");
      statusFuncs.stopSpinner();
    } catch (e) {
      if (e != "canceled") {
        let title = "title" in e ? e.title : "Error exporting as Jupyter notebook";
        errorDrawerFuncs.addFromError(title, e);
      }
      statusFuncs.clearStatusMessage();
      statusFuncs.stopSpinner();
    }
  }
  async function _exportDataTable() {
    try {
      let data = await (0, _communication_react.postPromise)("host", "get_collection_names_task", {
        "user_id": user_id
      });
      let new_name = await dialogFuncs.showModalPromise("ModalDialog", {
        title: "Export Data",
        field_title: "New Collection NameName",
        default_value: "new collection",
        existing_names: data.collection_names,
        checkboxes: [],
        handleClose: dialogFuncs.hideModal
      });
      const result_dict = {
        "export_name": new_name,
        "local_id": props.local_id,
        "user_id": window.user_id
      };
      await (0, _communication_react.postAjaxPromise)("export_data", result_dict);
      statusFuncs.statusMessage("Exported table as collection");
    } catch (e) {
      if (e != "canceled") {
        errorDrawerFuncs.addFromError("Error exporting table", e);
      }
    }
  }
  async function _consoleToNotebook() {
    try {
      const result_dict = {
        "local_id": props.local_id,
        "console_items": props.console_items,
        "user_id": window.user_id
      };
      await (0, _communication_react.postPromiseMain)(props.local_id, "console_to_notebook", result_dict, props.local_id);
    } catch (e) {
      errorDrawerFuncs.addFromError("Error converting to notebook", e);
    }
  }
  function menu_items() {
    let cc_name;
    let cc_icon;
    if (props.mState.doc_type == "none") {
      cc_name = "Add Collection";
      cc_icon = "add";
    } else {
      cc_name = "Change Collection";
      cc_icon = "exchange";
    }
    let items = [{
      name_text: "Save As...",
      icon_name: "floppy-disk",
      click_handler: _saveProjectAs
    }, {
      name_text: "Save",
      icon_name: "saved",
      click_handler: async () => {
        await _saveProject(!window.allow_heavy_saves);
      }
    }];
    if (window.allow_heavy_saves) {
      items.push({
        name_text: "Save Lite",
        icon_name: "saved",
        click_handler: async () => {
          await _saveProject(true);
        }
      });
    }
    items = items.concat([{
      name_text: "divider1",
      icon_name: null,
      click_handler: "divider"
    }, {
      name_text: "Export as Jupyter Notebook",
      icon_name: "export",
      click_handler: _exportAsJupyter
    }, {
      name_text: "Create Report From Notebook",
      icon_name: "document",
      click_handler: _exportAsReport
    }, {
      name_text: "Create Presentation from Notebook",
      icon_name: "presentation",
      click_handler: _exportAsPresentation
    }, {
      name_text: "Export Table as Collection",
      icon_name: "export",
      click_handler: _exportDataTable
    }, {
      name_text: "Open Console as Notebook",
      icon_name: "console",
      click_handler: _consoleToNotebook
    }, {
      name_text: "divider2",
      icon_name: null,
      click_handler: "divider"
    }, {
      name_text: cc_name,
      icon_name: cc_icon,
      click_handler: props.changeCollection
    }, {
      name_text: "Remove Collection",
      icon_name: "cross-circle",
      click_handler: props.removeCollection
    }]);
    let reduced_items = [];
    for (let item of items) {
      if (!props.hidden_items.includes(item.name_text)) {
        reduced_items.push(item);
      }
    }
    return reduced_items;
  }
  return /*#__PURE__*/_react.default.createElement(_menu_utilities.ToolMenu, {
    menu_name: "Project",
    menu_items: menu_items(),
    binding_dict: {},
    disabled_items: props.disabled_items,
    disable_all: false
  });
}
exports.ProjectMenu = ProjectMenu = /*#__PURE__*/(0, _react.memo)(ProjectMenu);
function DocumentMenu(props) {
  props = {
    disabled_items: [],
    ...props
  };
  const dialogFuncs = (0, _react.useContext)(_modal_react.DialogContext);
  const statusFuncs = (0, _react.useContext)(_toaster.StatusContext);
  async function _newDocument() {
    try {
      statusFuncs.startSpinner();
      let new_name = await dialogFuncs.showModalPromise("ModalDialog", {
        title: "New Document",
        field_title: "New Document Name",
        default_value: props.currentDoc,
        existing_names: props.documentNames,
        checkboxes: [],
        handleClose: dialogFuncs.hideModal
      });
      await (0, _communication_react.postPromiseMain)(props.local_id, "new_blank_document", {
        model_document_name: props.currentDoc,
        new_document_name: new_name
      }, props.local_id);
      statusFuncs.stopSpinner();
    } catch (e) {
      if (e != "canceled") {
        errorDrawerFuncs.addFromError(`Error adding new document`, e);
      }
      statusFuncs.stopSpinner();
    }
  }
  async function _duplicateDocument() {
    try {
      statusFuncs.startSpinner();
      let new_name = await dialogFuncs.showModalPromise("ModalDialog", {
        title: "Duplicate Document",
        field_title: "New Document Name",
        default_value: props.currentDoc,
        existing_names: props.documentNames,
        checkboxes: [],
        handleClose: dialogFuncs.hideModal
      });
      await (0, _communication_react.postPromiseMain)(props.local_id, "duplicate_document", {
        original_document_name: props.currentDoc,
        new_document_name: new_name
      }, props.local_id);
      statusFuncs.stopSpinner();
    } catch (e) {
      if (e != "canceled") {
        errorDrawerFuncs.addFromError(`Error duplicating document`, e);
      }
      statusFuncs.stopSpinner();
    }
  }
  async function _renameDocument() {
    try {
      statusFuncs.startSpinner();
      let new_name = await dialogFuncs.showModalPromise("ModalDialog", {
        title: "Rename Document",
        field_title: "New Document Name",
        default_value: props.currentDoc,
        existing_names: props.documentNames,
        checkboxes: [],
        handleClose: dialogFuncs.hideModal
      });
      await (0, _communication_react.postPromiseMain)(props.local_id, "rename_document", {
        old_document_name: props.currentDoc,
        new_document_name: new_name
      }, props.local_id);
      statusFuncs.stopSpinner();
    } catch (e) {
      if (e != "canceled") {
        errorDrawerFuncs.addFromError(`Error renaming document`, e);
      }
      statusFuncs.stopSpinner();
    }
  }
  const option_dict = {
    "New": _newDocument,
    "Duplicate": _duplicateDocument,
    "Rename": _renameDocument
  };
  const icon_dict = {
    "New": "document",
    "Duplicate": "duplicate",
    "Rename": "edit"
  };
  return /*#__PURE__*/_react.default.createElement(_menu_utilities.MenuComponent, {
    menu_name: "Document",
    option_dict: option_dict,
    icon_dict: icon_dict,
    binding_dict: {},
    disabled_items: props.disabled_items,
    hidden_items: []
  });
}
exports.DocumentMenu = DocumentMenu = /*#__PURE__*/(0, _react.memo)(DocumentMenu);
function ColumnMenu(props) {
  props = {
    disabled_items: [],
    ...props
  };
  function _shift_column_left() {
    let cnum = props.filtered_column_names.indexOf(props.selected_column);
    if (cnum == 0) return;
    let target_col = props.filtered_column_names[cnum - 1];
    props.moveColumn(props.selected_column, target_col);
  }
  function _shift_column_to_start() {
    let cnum = props.filtered_column_names.indexOf(props.selected_column);
    if (cnum == 0) return;
    let target_col = props.filtered_column_names[0];
    props.moveColumn(props.selected_column, target_col);
  }
  function _shift_column_right() {
    let cnum = props.table_spec.column_names.indexOf(props.selected_column);
    if (cnum == props.table_spec.column_names.length - 1) return;
    let target_col = props.table_spec.column_names[cnum + 2];
    props.moveColumn(props.selected_column, target_col);
  }
  function _shift_column_to_end() {
    let cnum = props.table_spec.column_names.indexOf(props.selected_column);
    if (cnum == props.table_spec.column_names.length - 1) return;
    props.moveColumn(props.selected_column, null);
  }
  const option_dict = {
    "Shift Left": _shift_column_left,
    "Shift Right": _shift_column_right,
    "Shift to Start": _shift_column_to_start,
    "Shift to End": _shift_column_to_end,
    "divider1": "divider",
    "Hide": props.hideColumn,
    "Hide in All Docs": props.hideInAll,
    "Unhide All": props.unhideAllColumns,
    "divider2": "divider",
    "Add Column": () => props.addColumn(false),
    "Add Column In All Docs": () => props.addColumn(true),
    "Delete Column": () => props.deleteColumn(false),
    "Delete Column In All Docs": () => props.deleteColumn(true)
  };
  const icon_dict = {
    "Shift Left": "direction-left",
    "Shift Right": "direction-right",
    "Shift to Start": "double-chevron-left",
    "Shift to End": "double-chevron-right",
    "Hide": "eye-off",
    "Hide in All Docs": "eye-off",
    "Unhide All": "eye-on",
    "Add Column": "add-column-right",
    "Add Column In All Docs": "add-column-right",
    "Delete Column": "remove-column",
    "Delete Column In All Docs": "remove-column"
  };
  return /*#__PURE__*/_react.default.createElement(_menu_utilities.MenuComponent, {
    menu_name: "Column",
    option_dict: option_dict,
    icon_dict: icon_dict,
    binding_dict: {},
    disabled_items: props.disabled_items,
    hidden_items: []
  });
}
ColumnMenu.propTypes = {
  moveColumn: _propTypes.default.func,
  table_spec: _propTypes.default.object,
  filtered_column_names: _propTypes.default.array,
  selected_column: _propTypes.default.string,
  hideColumn: _propTypes.default.func,
  hideInAll: _propTypes.default.func,
  unhideAllColumns: _propTypes.default.func,
  addColumn: _propTypes.default.func,
  deleteColumn: _propTypes.default.func,
  disabled_items: _propTypes.default.array
};
exports.ColumnMenu = ColumnMenu = /*#__PURE__*/(0, _react.memo)(ColumnMenu);
function RowMenu(props) {
  props = {
    disabled_items: [],
    ...props
  };
  const option_dict = {
    "Insert Row Before": props.insertRowBefore,
    "Insert Row After": props.insertRowAfter,
    "Duplicate Row": props.duplicateRow,
    "Delete Row": props.deleteRow
  };
  const icon_dict = {
    "Insert Row Before": "add-row-top",
    "Insert Row After": "add-row-bottom",
    "Duplicate Row": "add-row-bottom",
    "Delete Row": "remove-row-bottom"
  };
  return /*#__PURE__*/_react.default.createElement(_menu_utilities.MenuComponent, {
    menu_name: "Row",
    option_dict: option_dict,
    icon_dict: icon_dict,
    binding_dict: {},
    disabled_items: props.disabled_items,
    hidden_items: []
  });
}
exports.RowMenu = RowMenu = /*#__PURE__*/(0, _react.memo)(RowMenu);
function ViewMenu(props) {
  const errorDrawerFuncs = (0, _react.useContext)(_error_drawer.ErrorDrawerContext);
  function _shift_column_left() {
    let cnum = props.table_spec.column_names.indexOf(props.selected_column);
    if (cnum == 0) return;
    let target_col = props.table_spec.column_names[cnum - 1];
    _moveColumn(props.selected_column, target_col);
  }
  function _shift_column_right() {
    let cnum = props.table_spec.column_names.indexOf(props.selected_column);
    if (cnum == props.table_spec.column_names.length - 1) return;
    let target_col = props.table_spec.column_names[cnum + 2];
    _moveColumn(props.selected_column, target_col);
  }
  function _toggleExports() {
    props.setMainStateValue("show_exports_pane", !props.show_exports_pane);
  }
  function _toggleConsole() {
    props.setMainStateValue("show_console_pane", !props.show_console_pane);
  }
  function _toggleMetadata() {
    props.setMainStateValue("show_metadata", !props.show_metadata);
  }
  function option_dict() {
    let result = {};
    if (!props.is_notebook) {
      if (props.toggleTableShrink) {
        let table_opt_name = props.table_is_shrunk ? "Maximize Table" : "Minimize Table";
        result[table_opt_name] = props.toggleTableShrink;
        result["divider1"] = "divider";
      }
      let console_opt_name = props.show_console_pane ? "Hide Notebook" : "Show Notebook";
      result[console_opt_name] = _toggleConsole;
    }
    let exports_opt_name = props.show_exports_pane ? "Hide Exports" : "Show Exports";
    result[exports_opt_name] = _toggleExports;
    result["divider2"] = "divider";
    result["Show Error Drawer"] = errorDrawerFuncs.openErrorDrawer;
    result["Show Metadata"] = _toggleMetadata;
    return result;
  }
  function icon_dict() {
    let result = {};
    if (!props.is_notebook) {
      if (props.toggleTableShrink) {
        let opt_name = props.table_is_shrunk ? "Maximize Table" : "Minimize Table";
        result[opt_name] = props.table_is_shrunk ? "maximize" : "minimize";
      }
      let console_opt_name = props.show_console_pane ? "Hide Notebook" : "Show Notebook";
    }
    let exports_opt_name = props.show_exports_pane ? "Hide Exports" : "Show Exports";
    result[exports_opt_name] = "variable";
    result["Show Error Drawer"] = "panel-stats";
    result["Show Metadata"] = "panel-stats";
    return result;
  }
  return /*#__PURE__*/_react.default.createElement(_menu_utilities.MenuComponent, {
    menu_name: "View",
    option_dict: option_dict(),
    icon_dict: icon_dict(),
    disabled_items: [],
    binding_dict: {},
    disable_all: props.disable_all,
    hidden_items: []
  });
}
ViewMenu.propTypes = {
  table_is_shrunk: _propTypes.default.bool,
  toggleTableShrink: _propTypes.default.func,
  openErrorDrawer: _propTypes.default.func,
  show_exports_pane: _propTypes.default.bool,
  show_console_pane: _propTypes.default.bool,
  setMainStateValue: _propTypes.default.func
};
exports.ViewMenu = ViewMenu = /*#__PURE__*/(0, _react.memo)(ViewMenu);