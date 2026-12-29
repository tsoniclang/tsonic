/** [lld]
 * Owns: Project admission through final outcome
 * Excludes: Public host representation
 */

import { design } from "../design.js";
import type { Diagnostics } from "../diagnostics/diagnostics.js";
import { InputIssue } from "../diagnostics/input.js";
import type { LimitIssue } from "../diagnostics/refusal.js";
import { type mut } from "../platform/core.js";
import type { Program } from "../program/rows/program.js";
import type { NativeSlots } from "../types/formation/formation.js";
import type { SourceProject } from "./project.js";

export type Outcome = Program | InputIssue | Diagnostics | LimitIssue;

export function checkProject(project: mut<SourceProject>, slots: NativeSlots | null): Outcome {
    design();
}
