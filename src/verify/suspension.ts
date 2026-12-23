import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Body } from "../core/body.js";
import { Start, Advance, Await, Yield } from "../core/control.js";
import type { Edge } from "../core/edge.js";
import { Inputs, resultOf, returnedTo, partSlots } from "../core/inputs.js";
import type { ScopeId } from "../core/marks.js";
import type { Parts } from "../core/parts.js";
import type { Taken } from "../core/place.js";
import type { Operation, OperationId, OperationRow } from "../core/operation.js";
import { Slot, type SlotId, CaptureSlot } from "../core/slot.js";
import { Move, Write } from "../core/transfer.js";
import { issueCLOSE01, issueSEND01, issueSUSPEND03 } from "../diagnostics/codes.js";
import { chargeFlow } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Facts } from "../flow/facts.js";
import type { Merge } from "../flow/paths.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../platform/core.js";
import type { Span } from "../source/span.js";
import type { Course } from "./course.js";
import { dutyRelease } from "./evidence.js";
import type { Fallible } from "./fallible.js";
import { Journal, Misuse } from "./journal.js";
import { suspends } from "./outcome.js";
import { everything, type Recording } from "./recording.js";
import type { Records } from "./records.js";
import type { Rule } from "./rule.js";
import { wholeSlot } from "./suppliers.js";
import { declaration } from "./threads.js";
import type { Transport } from "./transport.js";
import type { Departing } from "./waiting.js";

// The value is in its slot, and the body has not waited since then.
class Stored implements ImplicitlyCopyable {
    constructor() {}
}

// It was there before the suspension `cut`, and before those in the chain `earlier`, which come before it in the text.
class Crossing implements ImplicitlyCopyable {
    readonly cut: OperationId;
    readonly earlier: Id<Mark>;

    constructor(cut: OperationId, earlier: Id<Mark>) {
        this.cut = cut;
        this.earlier = earlier;
    }
}

// On some path the body is being closed. The finalizer of this region ran first.
class Closing implements ImplicitlyCopyable {
    readonly protect: OperationId;

    constructor(protect: OperationId) { this.protect = protect; }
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

    stored(): Id<Mark> { return new Id<Mark>(0); }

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
        if (!is<Closing>(row)) throw new Error("Expected a body that is being closed");
        return row.protect;
    }

    private link(this: mut<Chains>, cut: OperationId, earlier: Id<Mark>): Id<Mark> {
        const next = this.rows.count();
        const known = this.known.insert(earlier.position, cut.position, next);
        return known === null ? this.rows.add(new Crossing(cut, earlier)) : new Id<Mark>(known);
    }

    add(this: mut<Chains>, chain: Id<Mark>, cut: OperationId): Id<Mark> {
        const start = this.stored();
        const one = this.link(cut, start);
        return this.join(chain, one);
    }

    // The suspensions of both. The later part of a chain comes first, so equal ends are found at once.
    join(this: mut<Chains>, left: Id<Mark>, right: Id<Mark>): Id<Mark> {
        let cuts = new IdList<OperationRow>();
        let first = left;
        let second = right;
        const none = this.stored();
        while (!first.same(second)) {
            // Nothing to add from a chain that has ended.
            if (second.same(none)) break;
            if (first.same(none)) {
                first = second;
                break;
            }
            const one = this.crossing(first);
            const other = this.crossing(second);
            this.work += 1;
            if (one === null || other === null) throw new Error("Expected a suspension");
            if (one.cut.position >= other.cut.position) {
                if (other.cut.same(one.cut)) second = other.earlier;
                cuts.append(one.cut);
                first = one.earlier;
            } else {
                cuts.append(other.cut);
                second = other.earlier;
            }
        }
        let result = first;
        while (cuts.count() !== 0) result = this.link(cuts.pop(), result);
        return result;
    }
}

// Which slots live across which suspension.
export class Survivors {
    private slots: IdList<Slot>;
    // One more than the last entry of each operation, and than the entry before each one.
    private lasts: Uint32Vector;
    private links: Uint32Vector;
    private known: PairIndex;

    constructor(body: Body) {
        this.slots = new IdList<Slot>();
        this.lasts = new Uint32Vector(body.rows.operations.count());
        this.links = new Uint32Vector(0xffff_ffff);
        this.known = new PairIndex();
        for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) this.lasts.append(0);
    }

    add(this: mut<Survivors>, operation: OperationId, slot: SlotId): void {
        if (this.known.insert(slot.position, operation.position, 0) !== null) return;
        this.links.append(this.lasts.at(operation.position));
        this.slots.append(slot);
        this.lasts.replace(operation.position, this.slots.count());
    }

    // The entries of an operation form a chain that ends with zero.
    first(operation: uint32): uint32 { return this.lasts.at(operation); }
    after(entry: uint32): uint32 { return this.links.at(entry - 1); }
    slot(entry: uint32): SlotId { return this.slots.at(entry - 1); }
}

// Values that live across a suspension, and a suspension while the body is being closed. The rules for owners and loans
// have accepted the body.
export class Suspension implements Rule<Slot, Mark>, Merge<Slot, Mark> {
    private readonly body: borrow<Body, course>;
    private readonly records: borrow<Records, records>;
    private readonly fallible: borrow<Fallible, fallible>;
    private transport: mut<Transport, transport>;
    private chains: Chains;
    survivors: Survivors;
    journal: Journal;
    private inputs: Inputs;
    // The slots that had a value when the log of the facts had the length `followed`, each once.
    private held: IdList<Slot>;
    private listed: Uint32Vector;
    private followed: uint32;
    // One for a slot that is always needed later: it has no name, or a release.
    private needed: Uint32Vector;
    // The chains that each slot was used with.
    private seen: PairIndex;
    // One for each slot with a finding, and the start of a sequence.
    private blamed: Uint32Vector;
    private start: OperationId | null;
    private recording: Recording;

    constructor(course: Course, records: Records, fallible: Fallible, transport: mut<Transport>) {
        const count = course.body.rows.slots.count();
        this.body = course.body;
        this.records = records;
        this.fallible = fallible;
        this.transport = transport;
        this.chains = new Chains();
        this.survivors = new Survivors(course.body);
        this.journal = new Journal();
        this.inputs = new Inputs();
        this.held = new IdList<Slot>();
        this.listed = new Uint32Vector(count);
        this.followed = 0;
        this.needed = new Uint32Vector(count);
        this.seen = new PairIndex();
        this.blamed = new Uint32Vector(count);
        this.start = null;
        this.recording = everything;
        for (let position: uint32 = 0; position < count; position += 1) {
            const id = new Id<Slot>(position);
            const releases = records.subjects.duty(records.subjects.slot(id)).same(dutyRelease);
            this.listed.append(0);
            this.blamed.append(0);
            const row = course.body.rows.slots.at(id);
            this.needed.append(!is<CaptureSlot>(row.role) && (releases || row.name === null) ? 1 : 0);
        }
    }

    // The key for the body as a whole.
    private whole(): SlotId { return new Id<Slot>(this.body.rows.slots.count()); }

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
            if (slot.same(this.whole()) || this.listed.at(slot.position) !== 0 || facts.get(slot) === null) continue;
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

    skips(operation: OperationId): boolean { return false; }

    take(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>, operation: OperationId, reports: mut<Reports>): boolean {
        const row = this.body.rows.operations.at(operation).operation;
        this.inputs.read(this.body.rows, row);
        for (let position: uint32 = 0; position < this.inputs.count(); position += 1) {
            const slot = this.inputs.at(position).slot;
            this.use(facts, slot, operation);
        }
        for (let position: uint32 = 0; position < this.inputs.count(); position += 1) {
            const input = this.inputs.at(position);
            if (input.taken) facts.set(input.slot, null);
        }
        const written = is<Write>(row) ? wholeSlot(this.body, row.place) : null;
        if (written !== null && this.captured(written)) this.use(facts, written, operation);
        const moved = is<Move>(row) ? wholeSlot(this.body, row.place) : null;
        if (moved !== null) facts.set(moved, null);
        if (!suspends(row)) return this.charge(operation, 0, reports);
        this.hand(row, operation);
        return this.suspend(facts, row, operation, reports);
    }

    private captured(slot: SlotId): boolean { return is<CaptureSlot>(this.body.rows.slots.at(slot).role); }

    // What the operation itself has while the body waits: a task, a sequence, or an item that nobody has asked for yet.
    private hand(this: mut<Suspension>, row: Operation, operation: OperationId): void {
        let value: Taken | null = null;
        if (is<Await>(row)) value = row.task;
        else if (is<Advance>(row)) value = row.sequence;
        else if (is<Yield>(row) && this.records.evidence.form().waits) value = row.value;
        const site = this.records.span(operation);
        if (is<Id<Slot>>(value)) this.examine(value, site);
    }

    // The value was needed across every suspension in its chain.
    private use(this: mut<Suspension>, facts: Facts<Slot, Mark>, slot: SlotId, operation: OperationId): void {
        const known = facts.get(slot);
        const last = known === null ? null : this.chains.crossing(known);
        if (known === null || last === null) return;
        const site = this.records.evidence.root(this.body.rows.operations.at(operation).origin);
        if (this.captured(slot)) {
            const related = declaration(this.records, slot);
            this.add(new Misuse(issueSUSPEND03, site, related));
            return;
        }
        // A slot without a name got its finding at the suspension.
        if (this.body.rows.slots.at(slot).name !== null) this.examine(slot, site);
        let chain = known;
        let next: Crossing | null = last;
        while (next !== null) {
            if (this.seen.insert(slot.position, chain.position, 0) !== null) return;
            this.survivors.add(next.cut, slot);
            this.chains.work += 1;
            chain = next.earlier;
            next = this.chains.crossing(chain);
        }
    }

    private suspend(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>, row: Operation, operation: OperationId,
        reports: mut<Reports>): boolean {
        const site = this.records.span(operation);
        const region = facts.get(this.whole());
        if (region !== null) {
            const origin = this.body.rows.operations.at(this.chains.region(region)).origin;
            const whole = this.records.evidence.span(origin);
            this.add(new Misuse(issueCLOSE01, site, whole));
        }
        if (is<Start>(row)) this.start = operation;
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
            if (this.needed.at(slot.position) !== 0) {
                this.survivors.add(operation, slot);
                if (!is<Start>(row)) this.examine(slot, site);
            }
            facts.set(slot, this.chains.add(chain, operation));
        }
        this.held.truncate(kept);
        return this.charge(operation, count, reports);
    }

    // Whether what is in the slot can go to another thread.
    private examine(this: mut<Suspension>, slot: SlotId, site: Span): void {
        if (!this.transport.slot(slot, site)) this.refuse(slot, site);
    }

    private refuse(this: mut<Suspension>, slot: SlotId, site: Span): void {
        if (!this.recording.findings) return;
        this.blamed.replace(slot.position, 1);
        const related = declaration(this.records, slot);
        this.add(new Misuse(issueSEND01, site, related));
    }

    private add(this: mut<Suspension>, entry: Misuse): void { if (this.recording.findings) this.journal.add(entry); }

    // A sequence can go to another thread before it has run, with everything that it was called with.
    finish(this: mut<Suspension>): void {
        const start = this.start;
        if (start === null) return;
        const site = this.records.span(start);
        for (let entry = this.survivors.first(start.position); entry !== 0; entry = this.survivors.after(entry)) {
            const slot = this.survivors.slot(entry);
            if (this.blamed.at(slot.position) === 0) this.examine(slot, site);
        }
    }

    give(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>, operation: OperationId, reports: mut<Reports>): boolean {
        const row = this.body.rows.operations.at(operation).operation;
        if (is<Parts>(row)) {
            const slots = partSlots(this.body.rows, row);
            for (let position: uint32 = 0; position < slots.count(); position += 1) this.store(facts, slots.at(position));
            return true;
        }
        const slot = is<Write>(row) ? wholeSlot(this.body, row.place) : resultOf(row);
        if (slot !== null) this.store(facts, slot);
        const back = returnedTo(row);
        if (back !== null) this.store(facts, back);
        return true;
    }

    leave(this: mut<Suspension>, facts: Facts<Slot, Mark>, scope: ScopeId, edge: Edge, reports: mut<Reports>): boolean {
        return true;
    }

    spills(scope: ScopeId | null, operation: OperationId): boolean { return this.fallible.at(scope, operation); }

    // The body as a whole has no scope.
    end(key: SlotId): OperationId | null {
        return key.same(this.whole()) ? null : this.records.scopes.end(this.body.rows.slots.at(key).scope);
    }

    quit(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>, scope: ScopeId, operation: OperationId, reports: mut<Reports>): boolean {
        return true;
    }

    forget(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>, scope: ScopeId, operation: OperationId, reports: mut<Reports>): boolean {
        const count = this.records.scopes.all(scope).count();
        for (let position: uint32 = 0; position < count; position += 1) {
            facts.set(new Id<Slot>(this.records.scopes.all(scope).at(position).position), null);
        }
        return this.charge(operation, count, reports);
    }

    record(this: mut<Suspension>, recording: Recording): void { this.recording = recording; }

    arrive(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>, protect: OperationId, waiting: Departing, reports: mut<Reports>): boolean {
        const slot = waiting.slot;
        if (slot !== null && waiting.failing) this.store(facts, slot);
        if (waiting.closing && facts.get(this.whole()) === null) facts.set(this.whole(), this.chains.closing(protect));
        return true;
    }

    resume(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>, protect: OperationId, waiting: Departing, reports: mut<Reports>): boolean {
        const slot = waiting.slot;
        if (slot !== null && waiting.failing) facts.set(slot, null);
        return true;
    }

    // The result that has waited is not needed any more.
    abandon(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>, scope: ScopeId, edge: Edge, slot: SlotId, reports: mut<Reports>): boolean {
        facts.set(slot, null);
        return true;
    }

    enter(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>, choice: OperationId, taken: boolean): void {}

    mark(): uint32 { return this.journal.count(); }
    rewind(this: mut<Suspension>, mark: uint32): void { this.journal.rewind(mark); }

    merge(this: mut<Suspension>, key: SlotId, left: Id<Mark> | null, right: Id<Mark> | null): Id<Mark> | null {
        if (left === null || right === null) return left ?? right;
        return key.same(this.whole()) ? left : this.chains.join(left, right);
    }
}

// Whether the walk has anything to do.
export function waits(body: Body): boolean {
    for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) {
        if (suspends(body.rows.operations.at(new Id<OperationRow>(row)).operation)) return true;
    }
    return false;
}
