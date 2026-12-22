import type { Body } from "../core/body.js";
import type { Edge } from "../core/edge.js";
import type { OperationId } from "../core/operation.js";
import type { DiagnosticCode } from "../diagnostics/detail.js";
import type { Facts } from "../flow/facts.js";
import { type borrow, is, move, type mut, type origins, type uint32 } from "../platform/core.js";
import type { Span } from "../source/span.js";
import type { Evidence } from "./evidence.js";
import { Journal, Misuse } from "./journal.js";
import { Lists } from "./lists.js";
import { Scopes } from "./scopes.js";
import type { State } from "./state.js";
import { FieldSubject, type Subject, type SubjectId, Subjects } from "./subjects.js";

export type Holdings = Facts<Subject, State>;

// What the rule and the releases of one body share.
export class Records {
    readonly body: borrow<Body, body>;
    readonly evidence: borrow<Evidence, evidence>;
    subjects: origins<Subjects, body | evidence>;
    readonly scopes: Scopes;
    lists: Lists;
    journal: Journal;
    // The last edge on which a hole was reported. One is enough for each edge.
    holed: Edge | null;

    constructor(body: Body, evidence: Evidence) {
        const subjects = new Subjects(body, evidence);
        this.scopes = new Scopes(body, subjects);
        this.body = body;
        this.evidence = evidence;
        this.subjects = move(subjects);
        this.lists = new Lists();
        this.journal = new Journal();
        this.holed = null;
    }

    span(operation: OperationId): Span { return this.evidence.span(this.body.rows.operations.at(operation).origin); }

    // The declaration of the subject, or the site if it has none.
    declaration(subject: SubjectId, site: Span): Span {
        const row = this.subjects.at(subject);
        if (is<FieldSubject>(row)) return this.evidence.span(row.origin);
        const name = this.body.rows.slots.at(this.subjects.root(subject)).name;
        return name === null ? site : this.evidence.span(name.origin);
    }

    // The same for an owner that nobody finished: the whole declaration and not only the name.
    source(subject: SubjectId, site: Span): Span {
        if (is<FieldSubject>(this.subjects.at(subject))) return this.declaration(subject, site);
        const name = this.body.rows.slots.at(this.subjects.root(subject)).name;
        return name === null ? site : this.evidence.declaration(name.origin);
    }

    misuse(this: mut<Records>, code: DiagnosticCode, site: Span, subject: SubjectId): void {
        const related = this.declaration(subject, site);
        this.journal.add(new Misuse(code, site, related));
    }

    // A new round of a loop finds the same things again.
    rewind(this: mut<Records>, mark: uint32): void {
        this.journal.rewind(mark);
        this.holed = null;
    }
}
