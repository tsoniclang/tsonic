import type { Id } from "../base/id.js";
import type { IdList } from "../base/id-list.js";
import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";
import type { Span } from "../source/span.js";

// Nodes are in preorder. A complete subtree occupies width consecutive rows.
export class Node implements ImplicitlyCopyable {
    readonly span: Span;
    readonly width: uint32;
    readonly firstChild: uint32;
    readonly childCount: uint32;

    constructor(span: Span, width: uint32, firstChild: uint32, childCount: uint32) {
        this.span = span;
        this.width = width;
        this.firstChild = firstChild;
        this.childCount = childCount;
    }
}

export type NodeId = Id<Node>;
export type NodeList = IdList<Node>;
export type NameId = Id<string>;
