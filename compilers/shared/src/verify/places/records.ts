import { Id } from "../../base/identity/id.js";
import { FieldStep, type PlaceId } from "../../core/storage/place.js";
import { CaptureSlot, isTemporary, type Slot, type SlotId } from "../../core/storage/slot.js";
import type { Body } from "../../core/bodies/body.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";
import type { Facts } from "../../flow/facts.js";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { dutyRelease, type Evidence } from "../state/evidence.js";
import { type Entry, Journal, Misuse } from "./journal.js";
import { Comparisons } from "./demands.js";
import { Lists } from "./lists.js";
import { everything, Points, type Recording } from "../state/recording.js";
import { Returns } from "../state/returns.js";
import { Scopes } from "../state/scopes.js";
import type { State } from "../state/state.js";
import { FieldSubject, type Subject, type SubjectId, Subjects } from "../state/subjects.js";

export type Holdings = Facts<Subject, State>;

// What the rule and the releases of one body share.
export class Records {
    readonly body: borrow<Body, body>;
    readonly evidence: borrow<Evidence, evidence>;
    subjects: origins<Subjects, body | evidence>;
    readonly scopes: Scopes;
    // Whether the findings count.
    readonly judges: boolean;
    // The first application when checking a closed generic body.
    readonly request: Span | null;
    points: Points;
    comparisons: Comparisons;
    lists: Lists;
    journal: Journal;
    // The last edge on which a hole was reported. One is enough for each edge.
    holed: Edge | null;
    recording: Recording;
    // Where the last release was that can fail.
    spilled: Span | null;
    // What stored the results that wait for a finalizer.
    returns: Returns;

    constructor(body: Body, evidence: Evidence, judges: boolean, request: Span | null) {
        this.request = request;
        const subjects = new Subjects(body, evidence, judges);
        this.scopes = new Scopes(body, subjects, evidence.singleUseRoot());
        this.body = body;
        this.evidence = evidence;
        this.judges = judges;
        this.subjects = move(subjects);
        this.points = new Points(true);
        this.comparisons = new Comparisons();
        this.lists = new Lists();
        this.journal = new Journal();
        this.holed = null;
        this.recording = everything;
        this.spilled = null;
        this.returns = new Returns(body);
    }

    receiverAt(place: PlaceId): SubjectId | null {
        const receiver = this.scopes.receiver;
        if (receiver === null) {
            return null;
        }
        const row = this.body.place(place);
        const root = row.root;
        if (!is<Id<Slot>>(root) || !root.same(receiver) || row.steps.count !== 1) {
            return null;
        }
        const step = this.body.step(this.body.at(row.steps, 0));
        return is<FieldStep>(step) ? this.subjects.slot(receiver) : null;
    }

    needsFrame(id: SlotId): boolean {
        const row = this.body.rows.slots.at(id);
        if (is<CaptureSlot>(row.role) && !this.evidence.singleUseRoot()) {
            return false;
        }
        const implicit = row.name === null && (!isTemporary(row) || !row.content.owned());
        return implicit || this.subjects.lenient(this.subjects.slot(id)).same(dutyRelease);
    }

    // Something about a finding, and something that the facts need.
    blame(this: mut<Records>, entry: Misuse): void {
        if (this.recording.findings) {
            this.journal.add(entry);
        }
    }
    note(this: mut<Records>, entry: Entry): void {
        if (!this.recording.facts) {
            return;
        }
        const point = this.recording.point;
        if (point === null) {
            throw new Error("Missing flow point for evidence");
        }
        this.journal.note(point, entry);
    }

    span(operation: OperationId): Span {
        return this.evidence.span(this.body.rows.operations.at(operation).origin);
    }

    // The declaration of the subject, or the site if it has none.
    declaration(subject: SubjectId, site: Span): Span {
        const row = this.subjects.at(subject);
        const origin = is<FieldSubject>(row) ? row.origin : null;
        if (origin !== null) {
            return this.evidence.span(origin);
        }
        const name = this.body.rows.slots.at(this.subjects.root(subject)).name;
        return name === null ? site : this.evidence.span(name.origin);
    }

    // The same for an owner that nobody finished: the whole declaration and not only the name.
    source(subject: SubjectId, site: Span): Span {
        if (is<FieldSubject>(this.subjects.at(subject))) {
            return this.declaration(subject, site);
        }
        const slot = this.subjects.root(subject);
        const name = this.body.rows.slots.at(slot).name;
        if (name !== null) {
            return this.evidence.declaration(name.origin);
        }
        const stored = this.returns.of(slot);
        return stored === null ? site : this.evidence.filled(this.body.rows.operations.at(stored).origin);
    }

    misuse(this: mut<Records>, code: DiagnosticCode, site: Span, subject: SubjectId): void {
        const related = this.declaration(subject, site);
        this.blame(Misuse.plain(code, site, related));
    }

    // A new round of a loop finds the same things again.
    rewind(this: mut<Records>, mark: uint32): void {
        this.journal.rewind(mark);
        this.holed = null;
    }
}
