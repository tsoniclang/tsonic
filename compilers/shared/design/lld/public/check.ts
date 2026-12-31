/** [lld]
 * Owns: `Check`, made from a program, an issue, diagnostics or a limit
 * Excludes: running a stage
 */

import { design } from "../design.js";
import type { Diagnostics } from "../diagnostics/diagnostics.js";
import type { InputIssue } from "../diagnostics/input.js";
import type { LimitIssue } from "../diagnostics/refusal.js";
import { type owned } from "../platform/core.js";
import { type List } from "../platform/list.js";
import type { Assembly } from "../program/rows/program.js";
import { type DiagnosticRow } from "./diagnostic.js";
import { IssueRow } from "./issue.js";
import { LimitRow } from "./limit.js";

export class Check {
    /** [lld] Only success supplies the project used for all later selections. */
    assembly: Assembly | null;
    readonly issue: IssueRow | null;
    readonly diagnostics: List<DiagnosticRow>;
    readonly limit: LimitRow | null;

    private constructor(
        assembly: owned<Assembly | null>,
        issue: owned<IssueRow | null>,
        diagnostics: owned<List<DiagnosticRow>>,
        limit: owned<LimitRow | null>,
    ) {
        design();
    }

    /** [lld] Move the same assembly from the successful project outcome. */
    static accepted(assembly: owned<Assembly>): Check {
        design();
    }
    static invalid(issue: InputIssue): Check {
        design();
    }
    static rejected(found: Diagnostics): Check {
        design();
    }
    static limited(issue: LimitIssue): Check {
        design();
    }
}
