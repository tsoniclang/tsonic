import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { ScopeId } from "../../core/storage/marks.js";
import { FieldStep, type PlaceId } from "../../core/storage/place.js";
import { CaptureSlot, isTemporary, type Slot, type SlotId } from "../../core/storage/slot.js";
import type { Body } from "../../core/bodies/body.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";
import type { Facts } from "../../flow/facts.js";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { dutyPlain, dutyRelease, type Evidence } from "../state/evidence.js";
import { Departure, type Entry, Journal, Misuse, Replacement } from "./journal.js";
import { Comparisons } from "./demands.js";
import { ForkStep, type ListRow, Lists, type ListStep, OwnerStep } from "./lists.js";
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
    // By exact departure point and scope. Zero in the scope column denotes replacement.
    private ranks: PairIndex;
    private sites: PairIndex;
    private operations: PairIndex;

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
        this.ranks = new PairIndex();
        this.sites = new PairIndex();
        this.operations = new PairIndex();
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

    // One-based step of the first possible wait. A fork tests the presence of a single
    // owner, so the waiting duties of both arms have that owner's release rank.
    private waitingStep(step: Id<ListStep>, found: Uint32Vector): uint32 {
        const row: ListStep = this.lists.step(step);
        if (is<ForkStep>(row)) {
            const first = found.at(row.first.position);
            return first !== 0 ? first : found.at(row.second.position);
        }
        if (is<OwnerStep>(row)) {
            const type = this.subjects.type(row.subject);
            if (!this.evidence.waitsAtEnd(type, false) || this.subjects.lenient(row.subject).same(dutyPlain)) {
                return 0;
            }
        } else if (row.plain || !this.evidence.waitsAtEnd(this.body.place(row.place).type, false)) {
            return 0;
        }
        return step.position + 1;
    }

    // The list graph points backwards. Solve shared suffixes once. No frame is
    // attached to a list, so the permission above is for ordinary execution.
    private firstWaits(): Uint32Vector {
        let found = new Uint32Vector(this.lists.count());
        for (let i: uint32 = 0; i < this.lists.count(); i += 1) {
            const list: ListRow = this.lists.at(new Id<ListRow>(i));
            const at: uint32 = list.step === null ? 0 : this.waitingStep(list.step, found);
            const later: uint32 = list.rest === null ? 0 : found.at(list.rest.position);
            found.append(at !== 0 ? at : later);
        }
        return move(found);
    }

    indexWaits(this: mut<Records>): void {
        if (this.lists.count() <= 1 || !this.evidence.form().waits) {
            return;
        }
        const found = this.firstWaits();
        for (let i: uint32 = 0; i < this.journal.count(); i += 1) {
            const entry = this.journal.at(i);
            if (is<Departure>(entry)) {
                const at = found.at(entry.releases.position);
                if (at === 0 || !this.recordWait(i, entry.edge.operation)) {
                    continue;
                }
                const point = this.journal.pointAt(i);
                if (entry.log === null) {
                    this.sites.insert(point, 1, entry.edge.operation.position);
                    continue;
                }
                const step: ListStep = this.lists.step(new Id<ListStep>(at - 1));
                if (!is<OwnerStep>(step)) {
                    throw new Error("A scope can only end a tracked owner");
                }
                const slot = this.subjects.root(step.subject);
                const prefix = found.at(entry.waited.position) !== 0;
                const next: uint32 = prefix ? 0 : this.scopes.rank(slot) + 1;
                this.ranks.insert(point, entry.scope.position + 1, next);
            } else if (is<Replacement>(entry)) {
                if (found.at(entry.releases.position) !== 0 && this.recordWait(i, entry.operation)) {
                    const point = this.journal.pointAt(i);
                    this.ranks.insert(point, 0, 0);
                }
            }
        }
    }

    private recordWait(this: mut<Records>, index: uint32, operation: OperationId): boolean {
        const point = this.journal.pointAt(index);
        if (this.points.activeClose(this.points.frame(point)) !== null) {
            return false;
        }
        this.operations.insert(operation.position, 0, 1);
        this.sites.insert(point, 0, operation.position);
        return true;
    }

    hasEndWait(): boolean {
        return this.sites.count() !== 0;
    }

    waitRank(point: uint32 | null, scope: ScopeId | null): uint32 | null {
        return point === null ? null : this.ranks.lookup(point, scope === null ? 0 : scope.position + 1);
    }

    waitsOnLoss(point: uint32 | null): boolean {
        return point !== null && this.sites.lookup(point, 1) !== null;
    }

    waitOperation(point: uint32): OperationId | null {
        const site = this.sites.lookup(point, 0);
        return site === null ? null : new Id<OperationRow>(site);
    }

    mayWait(operation: OperationId): boolean {
        return this.operations.lookup(operation.position, 0) !== null;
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
