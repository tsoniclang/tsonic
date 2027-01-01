/** [lld]
 * Data and work: Declaration rows, ids, lists and name queries
 * Excludes: type information
 */

import { design } from "../../design.js";
import { type Production } from "../../syntax/nodes/production.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { type owned, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { NameId, NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";

export class Declaration implements ImplicitlyCopyable {
    readonly definition: NodeId;
    readonly name: NodeId;
    readonly parent: Id<Declaration> | null;
    readonly end: uint32;

    constructor(definition: NodeId, name: NodeId, parent: Id<Declaration> | null, end: uint32) {
        design();
    }
}

export type DeclarationId = Id<Declaration>;
export type DeclarationList = IdList<Declaration>;

export function nameId(syntax: Syntax, node: NodeId): NameId {
    design();
}

export function spelling(syntax: Syntax, node: NodeId): string {
    design();
}

/** [lld] Only a type alias without an item in a described module binds an omitted input. It contributes a type but no module name. */
export function omittedAlias(syntax: Syntax, definition: NodeId): boolean {
    design();
}

export function libraryName(syntax: Syntax, definition: NodeId, name: NodeId): string {
    design();
}

export function definitionName(syntax: Syntax, node: NodeId): NodeId {
    design();
}

export function beside(data: Production): boolean {
    design();
}

export function exported(syntax: Syntax, node: NodeId): boolean {
    design();
}

export class PointedName implements ImplicitlyCopyable {
    readonly space: string;
    readonly name: string;

    constructor(space: owned<string>, name: owned<string>) {
        design();
    }
}

export function pointed(label: string): PointedName | null {
    design();
}
