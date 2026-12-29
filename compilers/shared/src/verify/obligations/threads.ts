import { cloneOf, MachineTarget } from "../../core/operations/machine.js";
import { type InputSink, type SlotInput, visitInputs } from "../../core/bodies/inputs.js";
import type { Constant, ConstantId } from "../../core/storage/constant.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { OrderedPositions } from "../../base/order/order.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { ClosureBuild, InterfaceBuild } from "../../core/operations/build.js";
import { Call, elementUse } from "../../core/operations/call.js";
import {
    type BodyId,
    type ExternalId,
    ExternalKey,
    InstanceKey,
    type ModuleConstantId,
} from "../../core/storage/key.js";
import { type Operation, OperationRow } from "../../core/operations/operation.js";
import type { PlaceId } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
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
import { ForkStep, type ListStep, OwnerStep } from "../places/lists.js";
import type { Outcome } from "../../core/bodies/verified.js";
import type { Records } from "../places/records.js";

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
            if (known === null) {
                break;
            }
            const previous: Need = rowAt(this.rows, known);
            if (compareSpans(previous.site, need.site) !== 0) {
                continue;
            }
            if (rank.at(need.runner.position) < rank.at(previous.runner.position)) {
                exchangeRow(this.rows, known, need);
            }
            return;
        }
        appendRow(this.rows, need);
    }

    count(): uint32 {
        return rowCount(this.rows);
    }
    at(position: uint32): Need {
        return rowAt(this.rows, position);
    }
}

// A template and its closed use can assign different numbers to the same external.
export class ThreadTie implements ImplicitlyCopyable {
    readonly site: Span;
    readonly operation: string;

    constructor(site: Span, operation: string) {
        this.site = site;
        this.operation = operation;
    }
}

// Which bodies are tied to their thread, by themselves or through calls. Bodies add to it in any order.
export class Threads {
    private rows: PairIndex;
    // What ties each body: the first such place in the source, an external operation called or named here.
    private reasons: List<ThreadTie | null>;
    private callers: IdList<Runner>;
    private callees: IdList<Runner>;
    private calls: PairIndex;
    private needs: List<Need>;

    constructor() {
        this.rows = new PairIndex();
        this.reasons = createList<ThreadTie | null>();
        this.callers = new IdList<Runner>();
        this.callees = new IdList<Runner>();
        this.calls = new PairIndex();
        this.needs = createList<Need>();
    }

    private runner(this: mut<Threads>, owner: Owner): RunnerId {
        const next = rowCount(this.reasons);
        const known = this.rows.insert(owner.number, 0, next);
        if (known !== null) {
            return new Id<Runner>(known);
        }
        appendRow<ThreadTie | null>(this.reasons, null);
        return new Id<Runner>(next);
    }

    // Only the first reason of a body in the source counts. Its operations and its releases come in another order.
    tie(this: mut<Threads>, owner: Owner, reason: ThreadTie): void {
        const row = this.runner(owner);
        const known: ThreadTie | null = rowAt(this.reasons, row.position);
        if (known === null || compareSpans(reason.site, known.site) < 0) {
            exchangeRow<ThreadTie | null>(this.reasons, row.position, reason);
        }
    }

    call(this: mut<Threads>, owner: Owner, body: BodyId): void {
        const caller = this.runner(owner);
        const callee = this.runner(ownerOf(body));
        if (this.calls.insert(caller.position, callee.position, 0) !== null) {
            return;
        }
        this.callers.append(caller);
        this.callees.append(callee);
    }

    // SEND01 at the site if the body turns out to be tied.
    need(this: mut<Threads>, site: Span, body: BodyId): void {
        const runner = this.runner(ownerOf(body));
        appendRow(this.needs, new Need(site, runner));
    }

    // The calls by their caller. A stage that joins graphs follows them.
    outgoing(): Callers<Runner> {
        return new Callers<Runner>(rowCount(this.reasons), this.callers);
    }

    // What ties the body by itself.
    reason(body: BodyId): ThreadTie | null {
        const row = this.rows.lookup(ownerOf(body).number, 0);
        return row === null ? null : rowAt(this.reasons, row);
    }

    called(body: BodyId, outgoing: Callers<Runner>): List<BodyId> {
        let bodies = createList<BodyId>();
        const row = this.rows.lookup(ownerOf(body).number, 0);
        if (row === null) {
            return move(bodies);
        }
        for (let link = outgoing.of(new Id<Runner>(row)); link !== 0; link = outgoing.after(link)) {
            appendRow<BodyId>(bodies, this.body(this.callees.at(link - 1)));
        }
        return move(bodies);
    }

    private body(runner: RunnerId): BodyId {
        return bodyOf(new Owner(this.rows.leftAt(runner.position)));
    }

    private known(row: uint32): ThreadTie {
        const reason: ThreadTie | null = rowAt(this.reasons, row);
        if (reason === null) {
            throw new Error("Missing source of the thread requirement for this body");
        }
        return reason;
    }

    // The bodies with a reason of their own, in the order of the reasons in the source.
    private tied(): IdList<Runner> {
        let rows = new Uint32Vector(0xffff_ffff);
        for (let row: uint32 = 0; row < rowCount(this.reasons); row += 1) {
            if (rowAt(this.reasons, row) !== null) {
                rows.append(row);
            }
        }
        const order = new OrderedPositions(rows.count(), (left, right) =>
            compareSpans(this.known(rows.at(left)).site, this.known(rows.at(right)).site),
        );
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
            const reason: ThreadTie | null = rowAt(this.reasons, callee.position);
            for (let link = uses.of(callee); link !== 0; link = uses.after(link)) {
                const caller = this.callers.at(link - 1);
                if (rowAt(this.reasons, caller.position) !== null) {
                    continue;
                }
                exchangeRow<ThreadTie | null>(this.reasons, caller.position, reason);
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
            if (rowAt(this.reasons, need.runner.position) !== null) {
                sites.offer(need, rank);
            }
        }
        for (let position: uint32 = 0; position < sites.count(); position += 1) {
            const need = sites.at(position);
            const reason = this.known(need.runner.position);
            const hint = `The thread restriction comes from ${reason.operation}.`;
            if (!reports.report(Finding.hinted(issueSEND01, need.site, reason.site, hint))) {
                return false;
            }
        }
        return reports.findingCount() === before;
    }
}

// A named function is an operand even when it is never called. A module
// constant cannot contain a function value (part 7, conversion to a constant).
class Names implements InputSink {
    values: IdList<Constant>;

    constructor() {
        this.values = new IdList<Constant>();
    }
    input(this: mut<Names>, _value: SlotInput): void {}
    path(this: mut<Names>, _id: PlaceId): void {}
    constant(this: mut<Names>, id: ConstantId, _take: boolean): void {
        this.values.append(id);
    }
    global(this: mut<Names>, _id: ModuleConstantId): void {}
}

// Reads one accepted body.
class Reader {
    private readonly owner: Owner;
    private readonly course: borrow<Course, course>;
    private threads: mut<Threads, threads>;

    constructor(owner: Owner, course: Course, threads: mut<Threads>) {
        this.owner = owner;
        this.course = course;
        this.threads = threads;
    }

    private runs(this: mut<Reader>, target: BodyId | ExternalId, site: Span): void {
        if (!is<Id<ExternalKey>>(target)) {
            this.threads.call(this.owner, target);
        } else if (!this.course.evidence.independent(target) || this.course.evidence.supplies(target)) {
            this.threads.tie(this.owner, new ThreadTie(site, this.course.evidence.externalName(target)));
        }
    }

    // A value is judged where it is made. Invoking a value already in
    // hand does not introduce another way to acquire a tied operation.
    read(this: mut<Reader>, operation: Operation, names: mut<Names>, site: Span): void {
        names.values.clear();
        visitInputs(names, this.course.body.rows, operation);
        for (let i: uint32 = 0; i < names.values.count(); i += 1) {
            const target = this.course.evidence.supplied(names.values.at(i));
            if (target !== null) {
                this.runs(target, site);
            }
        }
        if (is<ClosureBuild>(operation)) {
            this.threads.call(this.owner, operation.body);
            // The closure may leave this slot before its captures are released.
            for (let i: uint32 = 0; i < operation.captures.count; i += 1) {
                const rows: borrow<BodyRows> = this.course.body.rows;
                const capture = rows.captures.at(rows.pool.at(operation.captures, i));
                const slot = rows.slots.at(capture.value);
                if (!slot.content.owned()) {
                    continue;
                }
                const type = slot.type;
                this.type(type);
            }
        } else if (is<InterfaceBuild>(operation)) {
            const methods = this.course.evidence.methods(operation.delivery);
            for (let i: uint32 = 0; i < methods.count(); i += 1) {
                this.threads.call(this.owner, methods.at(i));
            }
            const concrete = this.course.body.rows.slots.at(operation.value).type;
            this.clean(concrete);
        } else if (is<Call>(operation)) {
            const target = operation.target;
            if (is<Id<InstanceKey> | Id<ExternalKey>>(target)) {
                this.runs(target, site);
            } else if (is<MachineTarget>(target)) {
                const clone = cloneOf(target.operation);
                if (clone !== null) {
                    this.runs(clone, site);
                }
                const access = elementUse(target);
                const element =
                    access !== null && access.use.releases ? this.course.evidence.element(access.type) : null;
                if (element !== null) {
                    this.clean(element);
                }
            }
        }
    }

    // The hooks that the release of a value runs.
    private clean(this: mut<Reader>, type: TypeId): void {
        const hooks = this.course.evidence.hooks(type);
        for (let position: uint32 = 0; position < hooks.count(); position += 1) {
            this.threads.call(this.owner, hooks.at(position));
        }
    }

    // The release of something in the slot: all of it, a part, or a value that is replaced.
    type(this: mut<Reader>, type: TypeId): void {
        const types = remainder(this.course.evidence, type);
        for (let position: uint32 = 0; position < types.count(); position += 1) {
            this.clean(types.at(position));
        }
    }
}

// The declaration of the slot, or where a temporary was filled.
export function declaration(records: Records, slot: SlotId): Span {
    const name = records.body.rows.slots.at(slot).name;
    if (name !== null) {
        return records.evidence.declaration(name.origin);
    }
    const filler = records.scopes.filler(slot);
    if (filler === null) {
        return records.evidence.routine();
    }
    return records.evidence.filled(records.body.rows.operations.at(filler).origin);
}

// Notes what an accepted body calls and releases.
export function relate(
    threads: mut<Threads>,
    owner: Owner,
    records: Records,
    outcomes: List<Outcome>,
    course: Course,
): void {
    let names = new Names();
    let reader = new Reader(owner, course, threads);
    const rows: borrow<BodyRows> = records.body.rows;
    for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
        const id = new Id<OperationRow>(position);
        const operation = rows.operations.at(id).operation;
        if (rowAt(outcomes, position).reached) {
            reader.read(operation, names, records.span(id));
        }
    }
    for (let position: uint32 = 0; position < records.lists.steps(); position += 1) {
        const step: ListStep = records.lists.step(new Id<ListStep>(position));
        if (is<ForkStep>(step)) {
            continue;
        }
        if (is<OwnerStep>(step)) {
            const subject = step.subject;
            if (!records.subjects.lenient(subject).same(dutyRelease)) {
                continue;
            }
            const root = records.subjects.root(subject);
            if (records.subjects.slot(root).same(subject) && !rows.slots.at(root).content.owned()) {
                continue;
            }
            reader.type(records.subjects.type(subject));
        } else if (!step.plain) {
            const place = rows.places.at(step.place);
            const root = place.root;
            if (!is<Id<Slot>>(root)) {
                throw new Error("A write to a constant");
            }
            reader.type(place.type);
        }
    }
}
