"use strict";

var _interopRequireDefault = require("@babel/runtime/helpers/interopRequireDefault");
Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.SortableComponent = void 0;
var _extends2 = _interopRequireDefault(require("@babel/runtime/helpers/extends"));
var _react = _interopRequireWildcard(require("react"));
var _core = require("@dnd-kit/core");
var _sortable = require("@dnd-kit/sortable");
var _utilities = require("@dnd-kit/utilities");
function _interopRequireWildcard(e, t) { if ("function" == typeof WeakMap) var r = new WeakMap(), n = new WeakMap(); return (_interopRequireWildcard = function (e, t) { if (!t && e && e.__esModule) return e; var o, i, f = { __proto__: null, default: e }; if (null === e || "object" != typeof e && "function" != typeof e) return f; if (o = t ? n : r) { if (o.has(e)) return o.get(e); o.set(e, f); } for (const t in e) "default" !== t && {}.hasOwnProperty.call(e, t) && ((i = (o = Object.defineProperty) && Object.getOwnPropertyDescriptor(e, t)) && (i.get || i.set) ? o(f, t, i) : f[t] = e[t]); return f; })(e, t); }
const SortableComponent = exports.SortableComponent = /*#__PURE__*/_react.default.memo(function SortableComponent(props) {
  const WrappedComponent = props.ElementComponent;
  const sensors = (0, _core.useSensors)((0, _core.useSensor)(_core.PointerSensor, {
    activationConstraint: {
      distance: 5
    }
  }));
  const ids = (0, _react.useMemo)(() => props.item_list.map(e => e[props.key_field_name]), [props.item_list, props.key_field_name]);
  const handleDragEnd = (0, _react.useCallback)(event => {
    const {
      active,
      over
    } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = props.item_list.findIndex(item => item[props.key_field_name] === active.id);
    const newIndex = props.item_list.findIndex(item => item[props.key_field_name] === over.id);
    props.onDragEnd(oldIndex, newIndex);
  }, [props.item_list, props.key_field_name, props.onDragEnd]);
  return /*#__PURE__*/_react.default.createElement(_core.DndContext, {
    sensors: sensors,
    collisionDetection: _core.closestCenter,
    onDragEnd: handleDragEnd
  }, /*#__PURE__*/_react.default.createElement(_sortable.SortableContext, {
    items: ids,
    strategy: _sortable.rectSortingStrategy
  }, /*#__PURE__*/_react.default.createElement("div", {
    className: props.className,
    style: props.style
  }, props.item_list.map((entry, index) => {
    const id = entry[props.key_field_name];
    return /*#__PURE__*/_react.default.createElement(DraggableItem, {
      key: id,
      id: id,
      index: index,
      entry: entry,
      WrappedComponent: WrappedComponent,
      extraProps: props.extraProps
    });
  }))));
});
function useStableListeners(listeners) {
  const ref = _react.default.useRef(listeners);
  _react.default.useEffect(() => {
    ref.current = listeners;
  }, [listeners]);
  return _react.default.useMemo(() => {
    if (!listeners) return listeners;
    const wrapped = {};
    for (const key of Object.keys(listeners)) {
      wrapped[key] = (...args) => ref.current?.[key]?.(...args);
    }
    return wrapped;
  }, []);
}
const DraggableItem = /*#__PURE__*/_react.default.memo(function DraggableItem({
  id,
  index,
  entry,
  WrappedComponent,
  extraProps
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = (0, _sortable.useSortable)({
    id
  });
  const stableListeners = useStableListeners(listeners); // or remove if you move handle into wrapper

  const style = {
    zIndex: isDragging ? 9999 : "auto",
    opacity: isDragging ? 0.8 : 1,
    transform: _utilities.CSS.Translate.toString(transform),
    transition
  };
  return /*#__PURE__*/_react.default.createElement("div", (0, _extends2.default)({
    ref: setNodeRef,
    style: style
  }, attributes), /*#__PURE__*/_react.default.createElement(WrappedComponent, (0, _extends2.default)({
    index: index,
    dragHandleProps: stableListeners
  }, entry, extraProps)));
});