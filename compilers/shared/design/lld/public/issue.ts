/** [lld]
 * Owns: `IssueRow`
 * Excludes: checking an input
 */

import { design } from "../design.js";
import type { InputIssue } from "../diagnostics/input.js";

export class IssueRow {
    readonly code: string;
    readonly field: string;
    readonly instance: string | null;
    readonly module: string | null;
    readonly path: string | null;
    readonly item: string | null;
    readonly native: string | null;

    constructor(issue: InputIssue) {
        design();
    }
}
