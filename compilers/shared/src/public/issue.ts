import type { InputIssue, InputSite } from "../diagnostics/input.js";
import { SiteRow } from "./diagnostic.js";

export class IssueSiteRow {
    readonly site: SiteRow;
    readonly value: string | null;

    constructor(origin: InputSite) {
        this.site = new SiteRow(origin.location);
        this.value = origin.value;
    }
}

// The first thing that is wrong with a project.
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
        const key = issue.key;
        const item = issue.item;
        this.code = issue.code;
        this.field = issue.field;
        this.instance = key === null ? null : key.instance;
        this.module = key === null ? null : key.module;
        this.path = issue.path;
        this.item = item === null ? null : item.id;
        this.native = item === null ? null : item.native;
        const cause = issue.cause;
        this.site = cause === null ? null : new IssueSiteRow(cause.site);
        const related = cause === null ? null : cause.related;
        this.related = related === null ? null : new IssueSiteRow(related);
    }
}
