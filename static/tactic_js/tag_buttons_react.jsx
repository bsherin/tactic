import React from "react";
import {memo, useState, useContext} from 'react';
import PropTypes from 'prop-types';

import {Menu, MenuItem, ContextMenuPopover, Tree} from "@blueprintjs/core";

import {remove_duplicates, useStateAndRef} from "./utilities_react";

import {SettingsContext} from "./settings"
import {DialogContext} from "./modal_react";
import {SearchForm} from "./library_widgets";

export {TagButtonList, get_all_parent_tags}

function get_all_parent_tags(tag_list) {
    var ptags = [];
    if (tag_list != undefined) {
        for (let the_tag of tag_list) {
            ptags = ptags.concat(get_parent_tags(the_tag))
        }
    }
    ptags = remove_duplicates(ptags);
    return ptags
}

function get_parent_tags(the_tag) {
    if (the_tag.search("/") == -1) {
        return []
    } else {
        let parent_tag = the_tag.slice(0, the_tag.lastIndexOf("/"));
        let ptags = get_parent_tags(parent_tag);
        ptags.push(parent_tag);
        return ptags
    }
}

function tag_to_list(the_tag) {
    return the_tag.split("/")
}

function TagMenu(props) {
    let disabled = props.tagstring === "all" || props.tagstring === "unfocus";
    return (
        <Menu>
            <MenuItem icon="target" disabled={disabled} onClick={() => {
                props.setTagRoot(props.tagstring);
                props.setShowContextMenu(false)
            }} text="Focus on Tag"/>
            <MenuItem icon="edit" disabled={disabled} onClick={() => {
                props.setTagRoot("all");
                props.setShowContextMenu(false)
            }} text="Show All Tags"/>
            <MenuItem icon="edit" disabled={disabled || !props.canRename} onClick={() => {
                props.rename_tag(props.tagstring);
                props.setShowContextMenu(false)
            }} text="Rename"/>
            <MenuItem icon="trash" disabled={disabled || !props.canDelete} onClick={() => {
                props.delete_tag(props.tagstring);
                props.setShowContextMenu(false);
            }} text="Delete"/>
        </Menu>
    )
}

TagMenu = memo(TagMenu);

function TagButtonList(props) {
    const [showContextMenu, setShowContextMenu] = useState(false);
    const [contextMenuTarget, setContentMenuTarget] = useState({left: 0, top: 0});
    const [contextMenuTagString, setContextMenuTagString] = useState("");

    const settingsContext = useContext(SettingsContext);
    const dialogFuncs = useContext(DialogContext);

    const [, setSearchString, searchStringRef] = useStateAndRef("");

    function _update_search_state(new_state) {
        setSearchString(new_state.search_string)
    }

    function _newNode(name, prelist) {
        let full_list = [...prelist];
        full_list.push(name);
        let tag_string = full_list.join("/");
        const base_class = "library-tree-node";
        return {
            id: tag_string,
            childNodes: [],
            label: name,
            icon: "tag",
            hasCaret: false,
            className: `${base_class} ${name == "hidden" ? "hidden-tag" : ""}`,
            isSelected: tag_string == props.active_tag,
            isExpanded: props.expanded_tags.includes(tag_string),
            nodeData: {tag_string: tag_string}
        }
    }

    function _nodeChild(node, child_name) {
        for (let c of node.childNodes) {
            if (c.label == child_name) {
                return c
            }
        }
        return null
    }

    function _handleNodeExpand(node) {
        if (!props.expanded_tags.includes(node.nodeData.tag_string)) {
            let expanded_tags = [...props.expanded_tags];
            expanded_tags.push(node.nodeData.tag_string);
            props.updateTagState({"expanded_tags": expanded_tags})
        }
    }

    function _handleNodeShrink(node) {
        if (props.expanded_tags.includes(node.nodeData.tag_string)) {

            let expanded_tags = [...props.expanded_tags];
            var index = expanded_tags.indexOf(node.nodeData.tag_string);
            if (index !== -1) expanded_tags.splice(index, 1);
            props.updateTagState({"expanded_tags": expanded_tags})
        }
    }

    function _handleNodeClick(node) {
        if (node.nodeData.tag_string == "unfocus") {
            props.updateTagState({tagRoot: "all"})
        } else {
            props.updateTagState({active_tag: node.nodeData.tag_string})
        }
    }

    function addChildren(node, tlist, prelist) {
        if (tlist.length == 0) return;
        let new_child = _newNode(tlist[0], prelist);
        node.childNodes.push(new_child);
        node.icon = "folder-close";
        node.hasCaret = true;
        let new_tlist = [...tlist];
        let new_prelist = [...prelist];
        let first_tag = new_tlist.shift();
        new_prelist.push(first_tag);
        addChildren(new_child, new_tlist, new_prelist);
    }

    function _digNode(node, tlist, prelist) {
        if (tlist.length == 0) return;
        let res = _nodeChild(node, tlist[0]);
        if (res == null) {
            addChildren(node, tlist, prelist)
        } else {
            let new_tlist = [...tlist];
            let new_prelist = [...prelist];
            let first_tag = new_tlist.shift();
            new_prelist.push(first_tag);
            tlist.shift();
            _digNode(res, new_tlist, new_prelist)
        }
    }

    function _buildTree(tag_list) {
        let cnodes = [];
        if (props.tagRoot != "all") {
            let unfocus_node = _newNode("unfocus", []);
            unfocus_node.icon = "undo";
            cnodes.push(unfocus_node)
        }
        let all_node = _newNode("all", []);
        all_node.icon = "clean";
        cnodes.push(all_node);
        let tree = {childNodes: cnodes};
        for (let tag of tag_list) {
            let tlist = tag_to_list(tag);
            _digNode(tree, tlist, [], true);
        }
        return tree.childNodes
    }

    function _rename_tag(tagstring) {
        const baseIndex = tagstring.lastIndexOf("/") + 1;
        const prefix = tagstring.slice(0, baseIndex);
        dialogFuncs.showModal("ModalDialog", {
            title: `Rename tag "${tagstring}"`,
            field_title: `New name for this tag in ${props.tagScope}`,
            handleSubmit: name => props.doTagRename(tagstring, prefix + name),
            default_value: tagstring.slice(baseIndex),
            validateName: name => {
                if (/\s|\//.test(name)) return "Tag names cannot contain spaces or slashes.";
                if (!prefix && ["all", "unfocus"].includes(name)) return "This name is reserved by the tag tree.";
            },
            handleClose: dialogFuncs.hideModal,
        });
    }

    function setTagRoot(tagstring) {
        props.updateTagState({"tagRoot": tagstring})
    }

    function _delete_tag(tagstring) {
        const confirm_text = `Remove the tag "${tagstring}" from ${props.tagScope}? Nested tags will be kept.`;
        dialogFuncs.showModal("ConfirmDialog", {
            title: `Delete tag "${tagstring}"`,
            text_body: confirm_text,
            cancel_text: "do nothing",
            submit_text: "delete",
            handleSubmit: () => {
                props.doTagDelete(tagstring)
            },
            handleClose: dialogFuncs.hideModal,
            handleCancel: null
        });
    }

    function _showContextMenu(node, nodepath, e) {
        e.preventDefault();
        setShowContextMenu(true);
        setContextMenuTagString(node.nodeData.tag_string);
        setContentMenuTarget({left: e.clientX, top: e.clientY});
    }

    function filterItem(item) {
        return searchStringRef.current == null || searchStringRef.current === "" || item.toLowerCase().includes(searchStringRef.current.toLowerCase())
    }

    let tlist = props.tag_list == undefined ? [] : props.tag_list;
    let parent_tags = get_all_parent_tags(tlist);

    let tag_list = [...tlist];
    tag_list = tag_list.concat(parent_tags);
    tag_list = remove_duplicates(tag_list);
    if (props.tagRoot != "all") {
        tag_list = tag_list.filter(x => x === props.tagRoot || x.startsWith(props.tagRoot + "/"))
    }
    tag_list = tag_list.filter(filterItem);
    tag_list.sort();
    let tree = _buildTree(tag_list);
    let tmenu = <TagMenu tagstring={contextMenuTagString}
                         canRename={!!props.doTagRename}
                         canDelete={!!props.doTagDelete && tlist.includes(contextMenuTagString)}
                         setShowContextMenu={setShowContextMenu}
                         delete_tag={_delete_tag}
                         setTagRoot={setTagRoot}
                         rename_tag={_rename_tag}/>;
    return (
        <div tabIndex="0" className="tactic-tag-button-list">
            <SearchForm allow_search_inside={false}
                        placeholder="Filter tags..."
                        field_width="100%"
                        marginBottom={10}
                        allow_search_metadata={false}
                        update_search_state={_update_search_state}
                        search_string={searchStringRef.current}
            />
            <ContextMenuPopover onClose={() => {
                setShowContextMenu(false)
            }}  // Without this doesn't close
                                content={tmenu}
                                isOpen={showContextMenu}
                                isDarkTheme={settingsContext.isDark()}
                                targetOffset={contextMenuTarget}/>
            <Tree contents={tree}
                  onNodeContextMenu={_showContextMenu}
                  onNodeClick={_handleNodeClick}
                  onNodeCollapse={_handleNodeShrink}
                  onNodeExpand={_handleNodeExpand}/>
        </div>
    )
}

TagButtonList = memo(TagButtonList);

TagButtonList.propTypes = {
    tag_list: PropTypes.array,
    updateTagState: PropTypes.func,
    doTagDelete: PropTypes.func,
    doTagRename: PropTypes.func,
};
