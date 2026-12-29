/** [lld]
 * Owns: Project a production and its grammar fields without rescanning
 * Excludes: Tree storage and name lookup
 */
import { design } from "../design.js";
import type { Syntax } from "../syntax/tree/tree.js";
import type { NodeId } from "../syntax/nodes/node.js";
import type { uint32 } from "../platform/core.js";
import type { List } from "../platform/list.js";

export class EdgeRow {
    readonly role: string;
    readonly ordinal: uint32;
    readonly node: uint32;

    constructor(role: string, ordinal: uint32, node: uint32) {
        design();
    }
}

export class Grammar {
    readonly production: string;
    value: string | null;
    flags: List<string>;
    children: List<EdgeRow>;

    constructor(production: string) {
        design();
    }
}

export function describeNode(syntax: Syntax, node: NodeId): Grammar {
    design();
}
