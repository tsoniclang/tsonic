/** [lld]
 * Data and work: Node and name identities
 * Excludes: storing a row, type or binding
 */

import type { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";

export class Node implements ImplicitlyCopyable {}

export type NodeId = Id<Node>;
export type NodeList = IdList<Node>;
export type NameId = Id<string>;
