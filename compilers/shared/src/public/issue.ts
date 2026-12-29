import type { InputIssue } from "../diagnostics/input.js";

// The first thing that is wrong with a project.
export class IssueRow {
    readonly code: string;
    readonly field: string;
    readonly instance: string | null;
    readonly module: string | null;
    readonly path: string | null;
    readonly item: string | null;
    readonly native: string | null;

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
    }
}
