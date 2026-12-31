/** [lld]
 * Owns: the category of each library class, whether its head and fields agree, and its device representation when one
 *   is declared
 * Excludes: layout
 * Read the single recursive domain of each binder before comparing it with a required library or
 * device parameter kind. Static shape arguments are still uint32.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { ThreadCapability } from "../../names/declarations/standard.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { Category, Released, type RuntimeRole } from "../../source/facts.js";
import { DeviceClass } from "../../source/external.js";
import type { Item } from "../../source/items.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Types } from "../../types/formation/formation.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { Annotations } from "./type-syntax.js";

export class ClassRule implements ImplicitlyCopyable {
    readonly category: Category;
    readonly identity: boolean;
    readonly equality: boolean;
    readonly finish: boolean;

    readonly device: DeviceClass | null;
    readonly runtime: RuntimeRole | null;

    readonly nativeError: boolean;

    constructor(category: Category, facts: Stated) {
        design();
    }

    handle(): boolean {
        design();
    }
    copied(): boolean {
        design();
    }
}

class Stated {
    nativeError: boolean;
    runtime: RuntimeRole | null;
    feature: string | null;
    device: boolean;
    encoded: boolean;
    category: Category | null;
    identity: boolean;
    equality: boolean;
    release: Released | null;

    constructor(item: Item) {
        design();
    }
}

export function itemOf(syntax: Syntax, node: NodeId): uint32 | null {
    design();
}

export function ruleOf(bindings: Bindings, owner: DeclarationId): ClassRule | null {
    design();
}

export function checkClass(
    bindings: Bindings,
    owner: DeclarationId,
    types: Types,
    type: TypeId,
    reports: mut<Reports>,
): boolean {
    design();
}

export function plain(bindings: Bindings, types: Types, type: TypeId): boolean {
    design();
}

export function uniformField(syntax: Syntax, node: NodeId): boolean {
    design();
}

export function fieldElement(types: Types, field: TypeId): TypeId {
    design();
}

export function addressField(bindings: Bindings, types: Types, element: TypeId): boolean {
    design();
}

export function checkContents(
    bindings: Bindings,
    types: mut<Types>,
    annotations: Annotations,
    reports: mut<Reports>,
): boolean {
    design();
}

export function crosses(syntax: Syntax, node: NodeId, capability: ThreadCapability): boolean | null {
    design();
}
