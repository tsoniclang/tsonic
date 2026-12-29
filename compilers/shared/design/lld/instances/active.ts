/** [lld]
 * Owns: Walk the blocks of a template with the closed types: which operations can run
 * Excludes: Asking about a type, writing rows, joining paths
 */

import { design } from "../design.js";
import type { Arena } from "../base/identity/arena.js";
import type { Body } from "../core/bodies/body.js";
import { type Constant } from "../core/storage/constant.js";
import type { Ways } from "../core/bodies/ways.js";
import type { Reports } from "../diagnostics/reports.js";
import { type mut } from "../platform/core.js";
import { Kept } from "./kept.js";
import { type Question } from "./question.js";

export function active<Q extends Question>(
    question: mut<Q>,
    body: Body,
    ways: Ways,
    constants: Arena<Constant>,
    reports: mut<Reports>,
): Kept | null {
    design();
}
