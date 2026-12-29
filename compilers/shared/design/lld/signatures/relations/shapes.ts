/** [lld]
 * Owns: the public field of a type by name, whether a type has a shape, and the members of a union that have it
 * Excludes: narrowing
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";

export class ShapeField implements ImplicitlyCopyable {
    readonly position: uint32 | null;
    readonly type: TypeId;

    constructor(position: uint32 | null, type: TypeId) {
        design();
    }
}

export function prepareShape(
    bindings: Bindings,
    headers: mut<Headers>,
    type: TypeId,
    site: Span,
    reports: mut<Reports>,
): boolean {
    design();
}

export function shapeField(bindings: Bindings, headers: Headers, type: TypeId, name: string): ShapeField | null {
    design();
}

export function hasShape(bindings: Bindings, headers: Headers, type: TypeId, shape: TypeId): boolean {
    design();
}

export function membersHaveShape(bindings: Bindings, headers: Headers, type: TypeId, shape: TypeId): boolean {
    design();
}

export function membersWithShape(bindings: Bindings, headers: Headers, type: TypeId, shape: TypeId): IdList<TypeRow> {
    design();
}
