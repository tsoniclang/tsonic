/** [lld]
 * Owns: What a use can do with a place, and the fields that members of a union share
 * Excludes: Finding them
 */

import { design } from "../../design.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { owned, ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

export class SourceField implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly place: uint32 | null;
    readonly to: TypeId;

    constructor(type: TypeId, place: uint32 | null, to: TypeId) {
        design();
    }
}

export class Rights implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly content: PassingMode;
    readonly writable: boolean;
    readonly movable: boolean;

    constructor(site: NodeId, content: PassingMode, writable: boolean, movable: boolean) {
        design();
    }

    project(site: NodeId, content: PassingMode, frozen: boolean): Rights {
        design();
    }
}

export class SharedMember implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly position: uint32 | null;

    constructor(type: TypeId, position: uint32 | null) {
        design();
    }
}

export class SharedName implements ImplicitlyCopyable {
    readonly text: string;
    readonly first: uint32;
    readonly count: uint32;

    constructor(text: owned<string>, first: uint32, count: uint32) {
        design();
    }
}

export class FieldAt implements ImplicitlyCopyable {
    readonly declaration: DeclarationId | null;
    readonly position: uint32;
    readonly name: uint32;

    constructor(declaration: DeclarationId | null, position: uint32, name: uint32) {
        design();
    }
}
