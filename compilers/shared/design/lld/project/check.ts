/** [lld]
 * Owns: Project admission through final outcome
 * Excludes: Public host representation
 */

import { design } from "../design.js";
import type { ProjectLimits } from "../source/limits.js";
import type { Diagnostics } from "../diagnostics/diagnostics.js";
import { InputIssue } from "../diagnostics/input.js";
import type { LimitIssue } from "../diagnostics/refusal.js";
import { type mut, type borrow } from "../platform/core.js";
import type { Assembly } from "../program/rows/program.js";
import type { SourceProject } from "./project.js";

import type { Bindings } from "../names/resolution/scopes.js";
import type { Syntax } from "../syntax/tree/tree.js";
import { Evidence } from "../program/assembly/compile.js";

export class Inspection {
    // [lld] Keep the admitted limits for member queries.
    queryLimits: ProjectLimits | null;
    parsed: Syntax | null;
    bound: Bindings | null;
    evidence: Evidence;
    constructor() {
        design();
    }
    syntax(): borrow<Syntax | null, this> {
        design();
    }
}

export function inspectSource(project: mut<SourceProject>, inspection: mut<Inspection>): Outcome {
    design();
}

export function readFileSyntax(project: mut<SourceProject>, inspection: mut<Inspection>): Outcome | null {
    design();
}

/** [lld] A successful check transfers both the frozen program and its one stamp source to the caller. */
export type Outcome = Assembly | InputIssue | Diagnostics | LimitIssue;

export function checkProject(project: mut<SourceProject>): Outcome {
    design();
}
