"use strict";

require("../tactic_css/tactic.scss");
var _react = _interopRequireWildcard(require("react"));
var _client = require("react-dom/client");
var _core = require("@blueprintjs/core");
var _blueprint_navbar = require("./blueprint_navbar");
var _toaster = require("./toaster");
var _communication_react = require("./communication_react");
var _utilities_react = require("./utilities_react");
function _interopRequireWildcard(e, t) { if ("function" == typeof WeakMap) var r = new WeakMap(), n = new WeakMap(); return (_interopRequireWildcard = function (e, t) { if (!t && e && e.__esModule) return e; var o, i, f = { __proto__: null, default: e }; if (null === e || "object" != typeof e && "function" != typeof e) return f; if (o = t ? n : r) { if (o.has(e)) return o.get(e); o.set(e, f); } for (const t in e) "default" !== t && {}.hasOwnProperty.call(e, t) && ((i = (o = Object.defineProperty) && Object.getOwnPropertyDescriptor(e, t)) && (i.get || i.set) ? o(f, t, i) : f[t] = e[t]); return f; })(e, t); }
window.global_id = "a" + (0, _utilities_react.guid)();
function _duplicate_main() {
  (0, _blueprint_navbar.render_navbar)("account");
  const domContainer = document.querySelector('#root');
  const root = (0, _client.createRoot)(domContainer);
  root.render(/*#__PURE__*/_react.default.createElement(DuplicateApp, null));
}
const field_names = ["username", "password", "confirm_password"];
var initial_fields = {};
for (let field of field_names) {
  initial_fields[field] = "";
}
var initial_helper_text = {};
for (let field of field_names) {
  initial_helper_text[field] = null;
}
function DuplicateApp(props) {
  const [fields, set_fields, fields_ref] = (0, _utilities_react.useStateAndRef)(initial_fields);
  const [helper_text, set_helper_text, helper_text_ref] = (0, _utilities_react.useStateAndRef)(initial_helper_text);
  function _onFieldChange(field, value) {
    let new_fields = {
      ...fields_ref.current
    };
    new_fields[field] = value;
    set_fields(new_fields);
  }
  function _submit_duplicate_info() {
    let pwd = fields_ref.current.password;
    let pwd2 = fields_ref.current.confirm_password;
    const data = {};
    if (pwd == "" || pwd2 == "") {
      let new_helper_text = {
        ...helper_text_ref.current,
        confirm_password: "Passwords cannot be empty"
      };
      set_helper_text(new_helper_text);
      return;
    }
    if (pwd != pwd2) {
      let new_helper_text = {
        ...helper_text_ref.current,
        confirm_password: "Passwords don't match"
      };
      set_helper_text(new_helper_text);
      return;
    }
    data.password = pwd;
    let fields = {
      ...fields_ref.current
    };
    fields.old_username = window.old_username;
    (0, _communication_react.postAjax)("attempt_duplicate", fields, function (result) {
      if (result.success) {
        (0, _toaster.doFlash)({
          "message": "Account successfully duplicated",
          "alert_type": "alert-success"
        });
      } else {
        data.alert_type = "alert-warning";
        (0, _toaster.doFlash)(data);
      }
    });
  }
  let field_items = Object.keys(fields_ref.current).map(field_name => /*#__PURE__*/_react.default.createElement(_core.FormGroup, {
    key: field_name,
    inline: true,
    style: {
      padding: 10
    },
    label: field_name,
    helperText: helper_text_ref.current[field_name]
  }, /*#__PURE__*/_react.default.createElement(_core.InputGroup, {
    type: "text",
    onChange: event => _onFieldChange(field_name, event.target.value),
    style: {
      width: 250
    },
    size: "large",
    fill: false,
    placeholder: field_name,
    value: fields_ref.current[field_name]
  })));
  let outer_style = {
    textAlign: "center",
    marginLeft: 50,
    marginTop: 50,
    height: "100%"
  };
  return /*#__PURE__*/_react.default.createElement(_react.Fragment, null, /*#__PURE__*/_react.default.createElement("div", {
    className: "d-flex flex-column",
    style: outer_style
  }, /*#__PURE__*/_react.default.createElement("form", {
    onSubmit: e => {
      e.preventDefault();
      _submit_duplicate_info();
    }
  }, field_items, /*#__PURE__*/_react.default.createElement("div", {
    className: "d-flex flex-row"
  }, /*#__PURE__*/_react.default.createElement(_core.Button, {
    icon: "log-in",
    size: "large",
    text: "Submit",
    onClick: _submit_duplicate_info
  })))));
}
DuplicateApp = /*#__PURE__*/(0, _react.memo)(DuplicateApp);
_duplicate_main();