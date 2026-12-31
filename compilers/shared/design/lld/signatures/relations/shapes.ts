/** [lld]
 * Owns: locating a public field on an individual structured type.
 * Use the exact field declaration after substitution. The field requirement and
 * the inference of a field pattern both use shapeField. No arm partition here.
 * Share the field position lookup with placement. It asks about a name
 * alone without requiring public access or a resolved component.
 * Excludes: deciding a condition and narrowing
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { TypeId } from "../../types/rows/type-rows.js";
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

export function fieldIndex(bindings: Bindings, headers: Headers, type: TypeId, name: string): uint32 | null {
    design();
}

export function shapeField(bindings: Bindings, headers: Headers, type: TypeId, name: string): ShapeField | null {
    design();
}
