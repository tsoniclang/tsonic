/** [lld]
 * Owns: deriving a field requirement from the subject's public fields.
 * Project read rights and exact normalized field types through every reachable
 * union arm. Require one determined capture for a projected field type.
 * Excludes: recognizing condition syntax, storing shape assumptions and ranking.
 */

import type { Bindings } from "../../names/resolution/scopes.js";
import { design } from "../../design.js";
import type { Subject } from "../../types/formation/bounds.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";

import type { ShapeField } from "./shapes.js";

// [lld] Read a single field on every arm under this subject's assumptions. Preserve
// its physical position only for a single concrete receiver. Use the same projection
// for field access, a record obligation and a capture from a record pattern.
export function fieldOn(bindings: Bindings, headers: Headers, subject: Subject, name: string): ShapeField | null {
    design();
}

export function meetsFields(bindings: Bindings, headers: Headers, subject: Subject, record: TypeId): boolean {
    design();
}
