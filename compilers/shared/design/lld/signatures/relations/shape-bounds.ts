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

export function meetsFields(bindings: Bindings, headers: Headers, subject: Subject, record: TypeId): boolean {
    design();
}
