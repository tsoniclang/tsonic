import type { Id } from "../base/id.js";
import type { IdList } from "../base/id-list.js";
import type { ImplicitlyCopyable } from "../platform/core.js";

// The identity of a node. Nodes are in preorder, and a complete subtree has consecutive numbers. `FileTree` has the columns.
export class Node implements ImplicitlyCopyable {}

export type NodeId = Id<Node>;
export type NodeList = IdList<Node>;
export type NameId = Id<string>;
