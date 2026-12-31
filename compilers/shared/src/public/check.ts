import type { Diagnostics } from "../diagnostics/diagnostics.js";
import type { InputIssue } from "../diagnostics/input.js";
import type { LimitIssue } from "../diagnostics/refusal.js";
import { move, type owned } from "../platform/core.js";
import { createList, type List } from "../platform/list.js";
import type { Assembly } from "../program/rows/program.js";
import { type DiagnosticRow, diagnosticRows } from "./diagnostic.js";
import { IssueRow } from "./issue.js";
import { LimitRow } from "./limit.js";

// The result of a check for JavaScript, which cannot see the class of a union. Exactly one of the four is present.
export class Check {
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
        this.assembly = move(assembly);
        this.issue = move(issue);
        this.diagnostics = move(diagnostics);
        this.limit = move(limit);
    }

    static accepted(assembly: owned<Assembly>): Check {
        return new Check(move(assembly), null, createList<DiagnosticRow>(), null);
    }
    static invalid(issue: InputIssue): Check {
        return new Check(null, new IssueRow(issue), createList<DiagnosticRow>(), null);
    }
    static rejected(found: Diagnostics): Check {
        return new Check(null, null, diagnosticRows(found), null);
    }
    static limited(issue: LimitIssue): Check {
        return new Check(null, null, createList<DiagnosticRow>(), new LimitRow(issue));
    }
}
