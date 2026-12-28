import { MachineTarget } from "../../core/operations/machine.js";
import { inputOf } from "../effects/course.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { OrderedPositions } from "../../base/order/order.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { functionOrigin } from "../../core/bodies/fillers.js";
import { ClosureBuild } from "../../core/operations/build.js";
import { BuiltInTarget, Call, elementUse, EvaluationTarget, ValueTarget } from "../../core/operations/call.js";
import { type BodyId, type ExternalId, ExternalKey, InstanceKey } from "../../core/storage/key.js";
import { OperationRow } from "../../core/operations/operation.js";
import type { Taken } from "../../core/storage/place.js";
import { CaptureSlot, Slot, type SlotId } from "../../core/storage/slot.js";
import { issueSEND01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { compareSpans, type Span } from "../../source/span.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Callers } from "../effects/callers.js";
import type { Course } from "../effects/course.js";
import { bodyOf, Owner, ownerOf } from "../places/demands.js";
import { dutyRelease } from "../state/evidence.js";
import { remainder } from "../state/remainder.js";
import { captured } from "./fallible.js";
import { ForkStep, type ListStep, OwnerStep } from "../places/lists.js";
import type { Outcome } from "../../core/bodies/verified.js";
import type { Records } from "../places/records.js";
import type { Suppliers } from "../effects/suppliers.js";

// A body, in the graph of calls.
export class Runner implements ImplicitlyCopyable {
    constructor() {}
}

type RunnerId = Id<Runner>;

// The body must be able to run in any thread.
class Need implements ImplicitlyCopyable {
    readonly site: Span;
    readonly runner: RunnerId;

    constructor(site: Span, runner: RunnerId) {
        this.site = site;
        this.runner = runner;
    }
}

// A place gets one finding, although a type can rely on many methods.
class Sites {
    private rows: List<Need>;
    private starts: PairIndex;

    constructor() {
        this.rows = createList<Need>();
        this.starts = new PairIndex();
    }

    offer(this: mut<Sites>, need: Need, rank: Uint32Vector): void {
        for (let copy: uint32 = 0; true; copy += 1) {
            const known = this.starts.insert(need.site.start(), copy, rowCount(this.rows));
            if (known === null) break;
            const previous: Need = rowAt(this.rows, known);
            if (compareSpans(previous.site, need.site) !== 0) continue;
            if (rank.at(need.runner.position) < rank.at(previous.runner.position)) exchangeRow(this.rows, known, need);
            return;
        }
        appendRow(this.rows, need);
    }

    count(): uint32 { return rowCount(this.rows); }
    at(position: uint32): Need { return rowAt(this.rows, position); }
}

// Which bodies are tied to their thread, by themselves or through calls. Bodies add to it in any order.
export class Threads {
    private rows: PairIndex;
    // What ties each body: the first such place in the source, an operation or a value whose release nobody knows.
    private reasons: List<Span | null>;
    private callers: IdList<Runner>;
    private callees: IdList<Runner>;
    private calls: PairIndex;
    private needs: List<Need>;
    private captures: PairIndex;

    constructor() {
        this.rows = new PairIndex();
        this.reasons = createList<Span | null>();
        this.callers = new IdList<Runner>();
        this.callees = new IdList<Runner>();
        this.calls = new PairIndex();
        this.needs = createList<Need>();
        this.captures = new PairIndex();
    }

    // Program search has independently demanded every supplier of this owned capture.
    transferred(this: mut<Threads>, owner: uint32, position: uint32): void { this.captures.insert(owner, position, 0); }

    proved(owner: Owner, position: uint32): boolean { return this.captures.lookup(owner.number, position) !== null; }

    private runner(this: mut<Threads>, owner: Owner): RunnerId {
        const next = rowCount(this.reasons);
        const known = this.rows.insert(owner.number, 0, next);
        if (known !== null) return new Id<Runner>(known);
        appendRow<Span | null>(this.reasons, null);
        return new Id<Runner>(next);
    }

    // Only the first reason of a body in the source counts. Its operations and its releases come in another order.
    tie(this: mut<Threads>, owner: Owner, reason: Span): void {
        const row = this.runner(owner);
        const known: Span | null = rowAt(this.reasons, row.position);
        if (known === null || compareSpans(reason, known) < 0) exchangeRow<Span | null>(this.reasons, row.position, reason);
    }

    call(this: mut<Threads>, owner: Owner, body: BodyId): void {
        const caller = this.runner(owner);
        const callee = this.runner(ownerOf(body));
        if (this.calls.insert(caller.position, callee.position, 0) !== null) return;
        this.callers.append(caller);
        this.callees.append(callee);
    }

    // SEND01 at the site if the body turns out to be tied.
    need(this: mut<Threads>, site: Span, body: BodyId): void {
        const runner = this.runner(ownerOf(body));
        appendRow(this.needs, new Need(site, runner));
    }

    // The calls by their caller. A stage that joins graphs follows them.
    outgoing(): Callers<Runner> { return new Callers<Runner>(rowCount(this.reasons), this.callers); }

    // What ties the body by itself.
    reason(body: BodyId): Span | null {
        const row = this.rows.lookup(ownerOf(body).number, 0);
        return row === null ? null : rowAt(this.reasons, row);
    }

    called(body: BodyId, outgoing: Callers<Runner>): List<BodyId> {
        let bodies = createList<BodyId>();
        const row = this.rows.lookup(ownerOf(body).number, 0);
        if (row === null) return move(bodies);
        for (let link = outgoing.of(new Id<Runner>(row)); link !== 0; link = outgoing.after(link)) {
            appendRow<BodyId>(bodies, this.body(this.callees.at(link - 1)));
        }
        return move(bodies);
    }

    private body(runner: RunnerId): BodyId { return bodyOf(new Owner(this.rows.leftAt(runner.position))); }

    private known(row: uint32): Span {
        const reason: Span | null = rowAt(this.reasons, row);
        if (reason === null) throw new Error("Missing source of the thread requirement for this body");
        return reason;
    }

    // The bodies with a reason of their own, in the order of the reasons in the source.
    private tied(): IdList<Runner> {
        let rows = new Uint32Vector(0xffff_ffff);
        for (let row: uint32 = 0; row < rowCount(this.reasons); row += 1) {
            if (rowAt(this.reasons, row) !== null) rows.append(row);
        }
        const order = new OrderedPositions(rows.count(), (left, right) =>
            compareSpans(this.known(rows.at(left)), this.known(rows.at(right))));
        let result = new IdList<Runner>();
        for (let position: uint32 = 0; position < rows.count(); position += 1) {
            result.append(new Id<Runner>(rows.at(order.at(position))));
        }
        return move(result);
    }

    // From these bodies to their callers, so each gets the reason with the fewest calls between, and of several the first one
    // in the source.
    private spread(this: mut<Threads>): Uint32Vector {
        let rank = zeros(rowCount(this.reasons));
        const uses = new Callers<Runner>(rowCount(this.reasons), this.callees);
        let pending = this.tied();
        for (let next: uint32 = 0; next < pending.count(); next += 1) {
            const callee = pending.at(next);
            rank.replace(callee.position, next);
            const reason: Span | null = rowAt(this.reasons, callee.position);
            for (let link = uses.of(callee); link !== 0; link = uses.after(link)) {
                const caller = this.callers.at(link - 1);
                if (rowAt(this.reasons, caller.position) !== null) continue;
                exchangeRow<Span | null>(this.reasons, caller.position, reason);
                pending.append(caller);
            }
        }
        return move(rank);
    }

    // After the last body. False if there is a finding or if the work is refused.
    solve(this: mut<Threads>, reports: mut<Reports>): boolean {
        const before = reports.findingCount();
        let sites = new Sites();
        const rank = this.spread();
        for (let position: uint32 = 0; position < rowCount(this.needs); position += 1) {
            const need: Need = rowAt(this.needs, position);
            if (rowAt(this.reasons, need.runner.position) !== null) sites.offer(need, rank);
        }
        for (let position: uint32 = 0; position < sites.count(); position += 1) {
            const need = sites.at(position);
            const reason = this.known(need.runner.position);
            if (!reports.report(Finding.plain(issueSEND01, need.site, reason))) return false;
        }
        return reports.findingCount() === before;
    }
}

// Reads one accepted body.
class Reader {
    private readonly owner: Owner;
    private readonly course: borrow<Course, course>;
    private readonly suppliers: borrow<Suppliers, suppliers>;
    private threads: mut<Threads, threads>;
    private released: PairIndex;

    constructor(owner: Owner, course: Course, suppliers: Suppliers, threads: mut<Threads>) {
        this.owner = owner;
        this.course = course;
        this.suppliers = suppliers;
        this.threads = threads;
        this.released = new PairIndex();
    }

    // Whether it is an external operation.
    private runs(this: mut<Reader>, target: BodyId | ExternalId, site: Span): boolean {
        if (!is<Id<ExternalKey>>(target)) {
            this.threads.call(this.owner, target);
            return false;
        }
        if (!this.course.evidence.independent(target)) this.threads.tie(this.owner, site);
        return true;
    }

    private transferred(slot: SlotId): boolean {
        const rows: borrow<BodyRows> = this.course.body.rows;
        const source = functionOrigin(rows, this.suppliers.fillers, slot);
        if (!is<Id<Slot>>(source)) return false;
        const role = rows.slots.at(source).role;
        return is<CaptureSlot>(role) && this.threads.proved(this.owner, role.position);
    }

    // A value that is called. Whether it is known to be an external operation.
    private value(this: mut<Reader>, callee: Taken, site: Span): boolean {
        const source = is<Id<Slot>>(callee) ? this.suppliers.of(callee) : callee;
        if (is<ClosureBuild>(source)) {
            this.threads.call(this.owner, source.body);
            return false;
        }
        const body = source === null || is<EvaluationTarget>(source) ? null : this.course.evidence.supplied(source);
        if (body !== null) return this.runs(body, site);
        if (is<Id<Slot>>(callee) && (this.transferred(callee)
            || !this.course.evidence.conceals(this.course.body.rows.slots.at(callee).type))) return false;
        this.threads.tie(this.owner, site);
        return false;
    }

    // Include calls and releases on this thread. A foreign transfer also requires an independent worker proof.
    private deliver(this: mut<Reader>, records: Records, row: Call, site: Span): void {
        for (let position: uint32 = 0; position < row.inputs.count; position += 1) {
            const input = inputOf(this.course.body, row, position);
            if (!is<Id<Slot>>(input)) {
                const body = this.course.evidence.supplied(input);
                if (body !== null) this.runs(body, site);
                continue;
            }
            if (!this.course.evidence.conceals(this.course.body.rows.slots.at(input).type)) continue;
            this.value(input, site);
            this.slot(records, input);
        }
    }

    call(this: mut<Reader>, records: Records, row: Call, site: Span): void {
        const target = row.target;
        if (is<EvaluationTarget>(target)) return;
        if (is<MachineTarget | BuiltInTarget>(target)) {
            const access = elementUse(target);
            const element = access !== null && access.use.releases ? this.course.evidence.element(access.type) : null;
            if (element !== null) {
                if (this.course.evidence.conceals(element)) this.threads.tie(this.owner, site);
                this.clean(element);
            }
            if (!is<BuiltInTarget>(target) || !target.operation.effect.calls) return;
            const called = inputOf(this.course.body, row, row.inputs.count - 1);
            this.value(called, site);
            return;
        }
        let external = false;
        if (is<Id<InstanceKey> | Id<ExternalKey>>(target)) external = this.runs(target, site);
        else if (is<ValueTarget>(target)) {
            const known = target.known;
            external = known === null || is<EvaluationTarget>(known) ? this.value(target.callee, site) : this.runs(known, site);
        } else this.threads.tie(this.owner, site);
        if (external) this.deliver(records, row, site);
    }

    // The hooks that the release of a value runs.
    private clean(this: mut<Reader>, type: TypeId): void {
        const hooks = this.course.evidence.hooks(type);
        for (let position: uint32 = 0; position < hooks.count(); position += 1) this.threads.call(this.owner, hooks.at(position));
    }

    // The release of something in the slot: all of it, a part, or a value that is replaced.
    type(this: mut<Reader>, records: Records, type: TypeId, root: SlotId): void {
        const types = remainder(this.course.evidence, type);
        for (let position: uint32 = 0; position < types.count(); position += 1) {
            if (this.course.evidence.conceals(types.at(position))) this.threads.tie(this.owner, declaration(records, root));
            this.clean(types.at(position));
        }
    }

    // A function that is known releases what it owns.
    slot(this: mut<Reader>, records: Records, slot: SlotId): void {
        let pending = new IdList<Slot>();
        pending.append(slot);
        while (pending.count() !== 0) {
            const id = pending.pop();
            const row: Slot = this.course.body.rows.slots.at(id);
            if (!row.content.owned() || this.released.insert(id.position, 0, 0) !== null) continue;
            const source = this.course.evidence.conceals(row.type) ? this.suppliers.of(id) : null;
            if (source === null) {
                if (!this.course.evidence.conceals(row.type) || !this.transferred(id)) this.type(records, row.type, id);
            } else if (is<ClosureBuild>(source)) captured(this.course, source, pending);
        }
    }
}

// The declaration of the slot, or where a temporary was filled.
export function declaration(records: Records, slot: SlotId): Span {
    const name = records.body.rows.slots.at(slot).name;
    if (name !== null) return records.evidence.declaration(name.origin);
    const filler = records.scopes.filler(slot);
    if (filler === null) return records.evidence.routine();
    return records.evidence.filled(records.body.rows.operations.at(filler).origin);
}

// Notes what an accepted body calls and releases.
export function relate(threads: mut<Threads>, owner: Owner, records: Records, outcomes: List<Outcome>, by: Reading): void {
    let reader = new Reader(owner, by.course, by.suppliers, threads);
    const rows: borrow<BodyRows> = records.body.rows;
    for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
        const id = new Id<OperationRow>(position);
        const operation = rows.operations.at(id).operation;
        if (is<Call>(operation) && rowAt(outcomes, position).reached) reader.call(records, operation, records.span(id));
    }
    for (let position: uint32 = 0; position < records.lists.steps(); position += 1) {
        const step: ListStep = records.lists.step(new Id<ListStep>(position));
        if (is<ForkStep>(step)) continue;
        if (is<OwnerStep>(step)) {
            const subject = step.subject;
            if (!records.subjects.lenient(subject).same(dutyRelease)) continue;
            const root = records.subjects.root(subject);
            if (records.subjects.slot(root).same(subject)) reader.slot(records, root);
            else reader.type(records, records.subjects.type(subject), root);
        } else if (!step.plain) {
            const place = rows.places.at(step.place);
            const root = place.root;
            if (!is<Id<Slot>>(root)) throw new Error("A write to a constant");
            reader.type(records, place.type, root);
        }
    }
}

// What a body is read with, besides what the rule for ownership has found.
export class Reading {
    readonly course: borrow<Course, course>;
    readonly suppliers: borrow<Suppliers, suppliers>;

    constructor(course: Course, suppliers: Suppliers) {
        this.course = course;
        this.suppliers = suppliers;
    }
}
