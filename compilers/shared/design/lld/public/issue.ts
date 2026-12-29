/** [lld]
 * Owns: `IssueRow`
 * Excludes: checking an input
 */

import { design } from "../design.js";
import type { InputIssue, InputSite } from "../diagnostics/input.js";
import { SiteRow } from "./diagnostic.js";

export class IssueSiteRow {
    readonly site: SiteRow;
    readonly value: string | null;

    constructor(origin: InputSite) {
        design();
    }
}

export class IssueRow {
    readonly code: string;
    readonly field: string;
    readonly instance: string | null;
    readonly module: string | null;
    readonly path: string | null;
    readonly item: string | null;
    readonly native: string | null;
    readonly site: IssueSiteRow | null;
    readonly related: IssueSiteRow | null;

    constructor(issue: InputIssue) {
        design();
    }
}
