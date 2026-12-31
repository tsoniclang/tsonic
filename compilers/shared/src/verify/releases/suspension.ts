import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import type { Edge } from "../../core/bodies/edge.js";
import { wholeSlot } from "../../core/bodies/fillers.js";
import { type OperationInputs, resultOf, returnedTo, partSlots } from "../../core/bodies/inputs.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { Parts } from "../../core/operations/parts.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { Slot, type SlotId, CaptureSlot } from "../../core/storage/slot.js";
import { Move, Write } from "../../core/operations/transfer.js";
import { suspends } from "../../core/bodies/walk.js";
import { issueCLOSE01, issueSUSPEND03 } from "../../diagnostics/codes.js";
import { chargeFlow } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Facts } from "../../flow/facts.js";
import type { Merge } from "../../flow/paths.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { Course } from "../effects/course.js";
import type { Fallible } from "../obligations/fallible.js";
import { Journal, Misuse } from "../places/journal.js";
import { everything, type Recording } from "../state/recording.js";
import { Endings } from "../places/uses.js";
import type { Records } from "../places/records.js";
import type { Rule } from "../effects/rule.js";
import type { Suppliers } from "../effects/suppliers.js";
import { declaration } from "../obligations/threads.js";
import type { Departing } from "../effects/waiting.js";

// The value is in its slot, and the body has not waited since then.
class Stored implements ImplicitlyCopyable {
    constructor() {}
}

// The value was present at this before point and every point of the prefix.
class Crossing implements ImplicitlyCopyable {
    readonly point: uint32;
    readonly earlier: Id<Mark>;

    constructor(point: uint32, earlier: Id<Mark>) {
        this.point = point;
        this.earlier = earlier;
    }
}

// On some path the body is being closed. The finalizer of this region ran first.
class Closing implements ImplicitlyCopyable {
    readonly protect: OperationId;

    constructor(protect: OperationId) {
        this.protect = protect;
    }
}

export type Mark = Stored | Crossing | Closing;

const closed: uint32 = 0xffff_ffff;

// Equal chains are one row.
class Chains {
    private rows: Arena<Mark>;
    private known: PairIndex;
    work: uint32;

    constructor() {
        let rows = new Arena<Mark>();
        rows.add(new Stored());
        this.rows = move(rows);
        this.known = new PairIndex();
        this.work = 0;
    }

    stored(): Id<Mark> {
        return new Id<Mark>(0);
    }

    crossing(chain: Id<Mark>): Crossing | null {
        const row: Mark = this.rows.at(chain);
        return is<Crossing>(row) ? row : null;
    }

    closing(this: mut<Chains>, protect: OperationId): Id<Mark> {
        const next = this.rows.count();
        const known = this.known.insert(closed, protect.position, next);
        return known === null ? this.rows.add(new Closing(protect)) : new Id<Mark>(known);
    }

    region(mark: Id<Mark>): OperationId {
        const row: Mark = this.rows.at(mark);
        if (!is<Closing>(row)) {
            throw new Error("Expected a body that is being closed");
        }
        return row.protect;
    }

    private link(this: mut<Chains>, point: uint32, earlier: Id<Mark>): Id<Mark> {
        const next = this.rows.count();
        const known = this.known.insert(earlier.position, point, next);
        return known === null ? this.rows.add(new Crossing(point, earlier)) : new Id<Mark>(known);
    }

    add(this: mut<Chains>, chain: Id<Mark>, point: uint32): Id<Mark> {
        const start = this.stored();
        const one = this.link(point, start);
        return this.join(chain, one);
    }

    // The suspensions of both. The later part of a chain comes first, so equal ends are found at once.
    join(this: mut<Chains>, left: Id<Mark>, right: Id<Mark>): Id<Mark> {
        let cuts = new Uint32Vector(0xffff_ffff);
        let first = left;
        let second = right;
        const none = this.stored();
        while (!first.same(second)) {
            // Nothing to add from a chain that has ended.
            if (second.same(none)) {
                break;
            }
            if (first.same(none)) {
                first = second;
                break;
            }
            const one = this.crossing(first);
            const other = this.crossing(second);
            this.work += 1;
            if (one === null || other === null) {
                throw new Error("Expected a suspension");
            }
            if (one.point >= other.point) {
                if (other.point === one.point) {
                    second = other.earlier;
                }
                cuts.append(one.point);
                first = one.earlier;
            } else {
                cuts.append(other.point);
                second = other.earlier;
            }
        }
        let result = first;
        while (cuts.count() !== 0) {
            result = this.link(cuts.pop(), result);
        }
        return result;
    }
}

// Ordered chains of distinct slots. Links are one-based.
class LiveSlots {
    private slots: IdList<Slot>;
    private lasts: Uint32Vector;
    private links: Uint32Vector;
    private known: PairIndex;

    constructor(limit: uint32) {
        this.slots = new IdList<Slot>();
        this.lasts = new Uint32Vector(limit);
        this.links = new Uint32Vector(0xffff_ffff);
        this.known = new PairIndex();
    }

    add(this: mut<LiveSlots>, key: uint32, slot: SlotId): boolean {
        if (this.known.insert(slot.position, key, 0) !== null) {
            return false;
        }
        this.lasts.extend(key + 1);
        this.links.append(this.lasts.at(key));
        this.slots.append(slot);
        this.lasts.replace(key, this.slots.count());
        return true;
    }

    first(key: uint32): uint32 {
        return key < this.lasts.count() ? this.lasts.at(key) : 0;
    }
    after(entry: uint32): uint32 {
        return this.links.at(entry - 1);
    }
    slot(entry: uint32): SlotId {
        return this.slots.at(entry - 1);
    }
}

// A frame saves exactly the slots needed by its own arrival. The operation
// also exposes the union to clients that allocate space for the whole body.
export class Survivors {
    private arrivals: LiveSlots;
    private operations: LiveSlots;

    constructor(body: Body) {
        this.arrivals = new LiveSlots(0xffff_ffff);
        this.operations = new LiveSlots(body.rows.operations.count());
    }

    add(this: mut<Survivors>, point: uint32, operation: uint32, slot: SlotId): boolean {
        if (!this.arrivals.add(point, slot)) {
            return false;
        }
        this.operations.add(operation, slot);
        return true;
    }

    firstAt(point: uint32): uint32 {
        return this.arrivals.first(point);
    }
    afterAt(entry: uint32): uint32 {
        return this.arrivals.after(entry);
    }
    slotAt(entry: uint32): SlotId {
        return this.arrivals.slot(entry);
    }

    first(operation: uint32): uint32 {
        return this.operations.first(operation);
    }
    after(entry: uint32): uint32 {
        return this.operations.after(entry);
    }
    slot(entry: uint32): SlotId {
        return this.operations.slot(entry);
    }
}

// Values that live across a suspension, and a suspension while the body is being closed. The rules for owners and loans
// have accepted the body.
export class Suspension implements Rule<Slot, Mark>, Merge<Slot, Mark> {
    private readonly body: borrow<Body, course>;
    private readonly records: borrow<Records, records>;
    private readonly fallible: borrow<Fallible, fallible>;
    private readonly suppliers: borrow<Suppliers, suppliers>;
    private chains: Chains;
    survivors: Survivors;
    journal: Journal;
    private readonly inputs: borrow<OperationInputs, course>;
    // The slots that had a value when the log of the facts had the length `followed`, each once.
    private held: IdList<Slot>;
    private listed: Uint32Vector;
    private followed: uint32;
    // A release or an implicit use requires storage even without a subsequent read.
    private needed: Uint32Vector;
    // The chains that each slot was used with.
    private seen: PairIndex;
    private recording: Recording;
    private endings: Endings;
    private checkedEnds: PairIndex;

    constructor(course: Course, records: Records, fallible: Fallible, suppliers: Suppliers) {
        const count = course.body.rows.slots.count();
        this.body = course.body;
        this.records = records;
        this.fallible = fallible;
        this.suppliers = suppliers;
        this.chains = new Chains();
        this.survivors = new Survivors(course.body);
        this.journal = new Journal();
        this.inputs = course.inputs;
        this.held = new IdList<Slot>();
        this.listed = new Uint32Vector(count);
        this.followed = 0;
        this.needed = new Uint32Vector(count);
        this.seen = new PairIndex();
        this.recording = everything;
        this.endings = new Endings();
        this.checkedEnds = new PairIndex();
        for (let position: uint32 = 0; position < count; position += 1) {
            const id = new Id<Slot>(position);
            this.listed.append(0);
            this.needed.append(records.needsFrame(id) ? 1 : 0);
        }
    }

    // The key for the body as a whole.
    private whole(): SlotId {
        return new Id<Slot>(this.body.rows.slots.count());
    }

    begin(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>): void {
        for (let position: uint32 = 0; position < this.body.inputs.count; position += 1) {
            const slot = this.body.rows.pool.at(this.body.inputs, position);
            this.store(facts, slot);
        }
        // They stay in the arrow. The task has none of them.
        for (let position: uint32 = 0; position < this.body.captures.count; position += 1) {
            const slot = this.body.rows.pool.at(this.body.captures, position);
            this.store(facts, slot);
        }
    }

    private store(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>, slot: SlotId): void {
        const mark = this.chains.stored();
        facts.set(slot, mark);
    }

    // Adds the slots that have got a value since the last time.
    private follow(this: mut<Suspension>, facts: Facts<Slot, Mark>): void {
        for (let position = this.followed; position < facts.logged(); position += 1) {
            const slot = facts.loggedAt(position).key;
            if (slot.same(this.whole()) || this.listed.at(slot.position) !== 0 || facts.get(slot) === null) {
                continue;
            }
            this.listed.replace(slot.position, 1);
            this.held.append(slot);
        }
        this.followed = facts.logged();
    }

    private charge(this: mut<Suspension>, operation: OperationId, more: uint32, reports: mut<Reports>): boolean {
        const work = this.chains.work + more;
        this.chains.work = 0;
        return work === 0 || reports.spend(work) || reports.admitWork(chargeFlow, work, this.records.span(operation));
    }

    skips(operation: OperationId): boolean {
        return false;
    }

    take(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>, operation: OperationId, reports: mut<Reports>): boolean {
        const row = this.body.rows.operations.at(operation).operation;
        const inputCount = this.inputs.of(operation).count();
        for (let position: uint32 = 0; position < inputCount; position += 1) {
            const slot = this.inputs.of(operation).at(position).slot;
            this.use(facts, slot, operation);
        }
        for (let position: uint32 = 0; position < inputCount; position += 1) {
            const input = this.inputs.of(operation).at(position);
            if (input.taken) {
                facts.set(input.slot, null);
            }
        }
        const written = is<Write>(row) ? wholeSlot(this.body.rows, row.place) : null;
        if (written !== null && this.captured(written)) {
            this.use(facts, written, operation);
        }
        const moved = is<Move>(row) ? wholeSlot(this.body.rows, row.place) : null;
        if (moved !== null) {
            facts.set(moved, null);
        }
        if (!suspends(row) && this.records.waitRank(this.recording.point, null) === null) {
            return this.charge(operation, 0, reports);
        }
        return this.suspend(facts, operation, false, reports);
    }

    private captured(slot: SlotId): boolean {
        return is<CaptureSlot>(this.body.rows.slots.at(slot).role);
    }

    // The value was needed across every suspension in its chain.
    private use(this: mut<Suspension>, facts: Facts<Slot, Mark>, slot: SlotId, operation: OperationId): void {
        const known = facts.get(slot);
        const last = known === null ? null : this.chains.crossing(known);
        if (known === null || last === null) {
            return;
        }
        if (this.captured(slot)) {
            const site = this.records.evidence.root(this.body.rows.operations.at(operation).origin);
            const related = declaration(this.records, slot);
            this.add(Misuse.plain(issueSUSPEND03, site, related));
            return;
        }
        let chain = known;
        let next: Crossing | null = last;
        while (next !== null) {
            if (this.seen.insert(slot.position, chain.position, 0) !== null) {
                return;
            }
            this.survive(next.point, slot);
            this.chains.work += 1;
            chain = next.earlier;
            next = this.chains.crossing(chain);
        }
    }

    // With a loan that stays, everything that it is made of is needed too.
    private survive(this: mut<Suspension>, point: uint32, slot: SlotId): void {
        const end = this.records.waitOperation(point);
        let pending = new IdList<Slot>();
        pending.append(slot);
        while (pending.count() !== 0) {
            const next = pending.pop();
            const fresh =
                end === null
                    ? this.survivors.add(point, this.records.points.site(point), next)
                    : this.checkedEnds.insert(point, next.position, 1) === null;
            if (!fresh) {
                continue;
            }
            if (this.records.evidence.excludesSuspension(this.body.rows.slots.at(next).type)) {
                const wait = end ?? new Id<OperationRow>(this.records.points.site(point));
                const site = this.records.span(wait);
                const related = declaration(this.records, next);
                this.add(Misuse.plain(issueSUSPEND03, site, related));
            }
            const backing = this.suppliers.backing(next);
            if (backing !== null) {
                pending.append(backing);
            }
            const parts = this.suppliers.parts(next);
            this.chains.work += parts.count();
            for (let position: uint32 = 0; position < parts.count(); position += 1) {
                pending.append(parts.at(position));
            }
        }
    }

    private suspend(
        this: mut<Suspension>,
        facts: mut<Facts<Slot, Mark>>,
        operation: OperationId,
        leaving: boolean,
        reports: mut<Reports>,
    ): boolean {
        const point = this.recording.point;
        if (point === null) {
            throw new Error("Missing suspension point");
        }
        const end = this.records.waitOperation(point);
        const region = facts.get(this.whole());
        if (end === null && region !== null) {
            const site = this.records.span(operation);
            const origin = this.body.rows.operations.at(this.chains.region(region)).origin;
            const whole = this.records.evidence.span(origin);
            this.add(Misuse.plain(issueCLOSE01, site, whole));
        }
        if (end === null && this.records.points.site(point) !== operation.position) {
            throw new Error("Unmatched suspension point");
        }
        this.follow(facts);
        const count = this.held.count();
        let kept: uint32 = 0;
        for (let position: uint32 = 0; position < count; position += 1) {
            const slot = this.held.at(position);
            const chain = facts.get(slot);
            if (chain === null) {
                this.listed.replace(slot.position, 0);
                continue;
            }
            this.held.replace(kept, slot);
            kept += 1;
            if (leaving && this.endings.past(this.records, slot)) {
                continue;
            }
            if (this.needed.at(slot.position) !== 0) {
                this.survive(point, slot);
            }
            facts.set(slot, this.chains.add(chain, point));
        }
        this.held.truncate(kept);
        return this.charge(operation, count, reports);
    }

    private add(this: mut<Suspension>, entry: Misuse): void {
        if (this.recording.findings) {
            this.journal.add(entry);
        }
    }

    give(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>, operation: OperationId, reports: mut<Reports>): boolean {
        const instruction: borrow<OperationRow> = this.body.rows.operations.at(operation);
        const row = instruction.operation;
        if (is<Parts>(row)) {
            const slots = partSlots(this.body.rows, row);
            for (let position: uint32 = 0; position < slots.count(); position += 1) {
                this.store(facts, slots.at(position));
            }
            return true;
        }
        const slot = is<Write>(row) ? wholeSlot(this.body.rows, row.place) : resultOf(instruction.operation);
        const back = returnedTo(instruction.operation);
        if (slot !== null) {
            this.store(facts, slot);
        }
        if (back !== null) {
            this.store(facts, back);
        }
        return true;
    }

    leave(
        this: mut<Suspension>,
        facts: mut<Facts<Slot, Mark>>,
        scope: ScopeId,
        edge: Edge,
        reports: mut<Reports>,
    ): boolean {
        if (!this.records.hasEndWait()) {
            return true;
        }
        this.endings.leave(scope, edge, this.records.scopes.end(scope));
        const before = this.records.waitRank(this.recording.point, scope);
        if (before !== null) {
            this.endings.until(before);
            if (!this.suspend(facts, edge.operation, true, reports)) {
                return false;
            }
        }
        this.endings.done();
        return true;
    }

    spills(scope: ScopeId | null, operation: OperationId): boolean {
        return this.fallible.atPoint(scope, operation, this.recording.point);
    }

    // The body as a whole has no scope.
    end(key: SlotId): OperationId | null {
        return key.same(this.whole()) ? null : this.records.scopes.end(this.body.rows.slots.at(key).scope);
    }

    quit(
        this: mut<Suspension>,
        facts: mut<Facts<Slot, Mark>>,
        scope: ScopeId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean {
        return true;
    }

    forget(
        this: mut<Suspension>,
        facts: mut<Facts<Slot, Mark>>,
        scope: ScopeId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean {
        const count = this.records.scopes.count(scope);
        for (let position: uint32 = 0; position < count; position += 1) {
            facts.set(new Id<Slot>(this.records.scopes.at(scope, position).position), null);
        }
        return this.charge(operation, count, reports);
    }

    record(this: mut<Suspension>, recording: Recording): void {
        this.recording = recording;
    }

    arrive(
        this: mut<Suspension>,
        facts: mut<Facts<Slot, Mark>>,
        protect: OperationId,
        waiting: Departing,
        reports: mut<Reports>,
    ): boolean {
        const slot = waiting.slot;
        if (slot !== null && waiting.failing) {
            // The pending error is consumed by the exit itself, without an explicit operand.
            if (waiting.waits) {
                this.needed.replace(slot.position, 1);
            }
            this.store(facts, slot);
        }
        if (waiting.closing && facts.get(this.whole()) === null) {
            facts.set(this.whole(), this.chains.closing(protect));
        }
        return true;
    }

    resume(
        this: mut<Suspension>,
        facts: mut<Facts<Slot, Mark>>,
        protect: OperationId,
        waiting: Departing,
        reports: mut<Reports>,
    ): boolean {
        const slot = waiting.slot;
        if (slot !== null && waiting.failing) {
            facts.set(slot, null);
        }
        return true;
    }

    // The result that has waited is not needed any more.
    abandon(
        this: mut<Suspension>,
        facts: mut<Facts<Slot, Mark>>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean {
        facts.set(slot, null);
        return true;
    }

    lose(
        this: mut<Suspension>,
        facts: mut<Facts<Slot, Mark>>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean {
        facts.set(slot, null);
        return !this.records.waitsOnLoss(this.recording.point) || this.suspend(facts, edge.operation, true, reports);
    }

    enter(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>, choice: OperationId, taken: boolean): void {}

    mark(): uint32 {
        return this.journal.count();
    }
    rewind(this: mut<Suspension>, mark: uint32): void {
        this.journal.rewind(mark);
    }

    merge(this: mut<Suspension>, key: SlotId, left: Id<Mark> | null, right: Id<Mark> | null): Id<Mark> | null {
        if (left === null || right === null) {
            return left ?? right;
        }
        return key.same(this.whole()) ? left : this.chains.join(left, right);
    }
}

// Whether the walk has anything to do.
export function waits(body: Body): boolean {
    for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) {
        if (suspends(body.rows.operations.at(new Id<OperationRow>(row)).operation)) {
            return true;
        }
    }
    return false;
}
