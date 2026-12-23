import { Id } from "../base/id.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Block } from "../core/block.js";
import type { BodyRows } from "../core/body.js";
import { Call } from "../core/call.js";
import { Advance, Await, Choose, Loop, Protect, Scope, Yield } from "../core/control.js";
import type { ScopeId } from "../core/marks.js";
import type { Operation, OperationId, OperationRow } from "../core/operation.js";
import { ElementStep, type PlaceId } from "../core/place.js";
import { type Continuation, type LivePlace, Release, type ReleaseList, type ReleaseStep } from "../core/release.js";
import { type Slot, type SlotId, SlotUse, temporarySlot } from "../core/slot.js";
import { Borrow, Pin, Unpin, Write } from "../core/transfer.js";
import type { Facts, Verified } from "../core/verified.js";
import { type borrow, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowCount, type List } from "../platform/list.js";
import { mutablePassing } from "../types/type-rows.js";
import { Inputs, resultOf } from "../core/inputs.js";

// One number for each slot of a body.
class SlotNumbers {
    private values: Uint32Vector;

    constructor(count: uint32) {
        this.values = new Uint32Vector(count);
        for (let position: uint32 = 0; position < count; position += 1) this.values.append(0);
    }

    at(slot: SlotId): uint32 { return this.values.at(slot.position); }
    set(this: mut<SlotNumbers>, slot: SlotId, value: uint32): void { this.values.replace(slot.position, value); }
    add(this: mut<SlotNumbers>, slot: SlotId): void {
        const value = this.at(slot) + 1;
        this.set(slot, value);
    }
}

// How often each slot is written and read, and which slots something outside the operations refers to.
class SlotAccess {
    writes: SlotNumbers;
    reads: SlotNumbers;
    // A release, a suspension or a finalizer needs the slot.
    kept: SlotNumbers;
    // Someone else can hold a loan that changes it.
    lent: SlotNumbers;

    constructor(count: uint32) {
        this.writes = new SlotNumbers(count);
        this.reads = new SlotNumbers(count);
        this.kept = new SlotNumbers(count);
        this.lent = new SlotNumbers(count);
    }

    private keep(this: mut<SlotAccess>, body: BodyRows, place: PlaceId): void {
        const row = body.places.at(place);
        const root = row.root;
        if (is<Id<Slot>>(root)) this.kept.set(root, 1);
        for (let position: uint32 = 0; position < row.steps.count; position += 1) {
            const step = body.steps.at(body.pool.at(row.steps, position));
            if (!is<ElementStep>(step)) continue;
            const index = step.index;
            if (is<Id<Slot>>(index)) this.kept.set(index, 1);
        }
    }

    operations(this: mut<SlotAccess>, body: BodyRows): void {
        let inputs = new Inputs();
        for (let row: uint32 = 0; row < body.operations.count(); row += 1) {
            const operation = body.operations.at(new Id<OperationRow>(row)).operation;
            inputs.read(body, operation);
            for (let position: uint32 = 0; position < inputs.count(); position += 1) this.reads.add(inputs.at(position).slot);
            const result = resultOf(operation);
            if (result !== null) this.writes.add(result);
            if (is<Write>(operation)) {
                const place = body.places.at(operation.place);
                const root = place.root;
                if (is<Id<Slot>>(root) && place.steps.count === 0) this.writes.add(root);
            } else if (is<Borrow>(operation) && operation.access.same(mutablePassing)) {
                const root = body.places.at(operation.place).root;
                if (is<Id<Slot>>(root)) this.lent.set(root, 1);
            }
        }
    }

    facts(this: mut<SlotAccess>, body: BodyRows, facts: Facts): void {
        for (let row: uint32 = 0; row < facts.releases.count(); row += 1) {
            const step = facts.releases.at(new Id<ReleaseStep>(row));
            if (!is<Release>(step) || step.plain) continue;
            this.keep(body, step.place);
        }
        for (let row: uint32 = 0; row < facts.live.count(); row += 1) this.keep(body, facts.live.at(new Id<LivePlace>(row)).place);
        for (let row: uint32 = 0; row < facts.continuations.count(); row += 1) {
            const value = facts.continuations.at(new Id<Continuation>(row)).value;
            if (value !== null) this.kept.set(value, 1);
        }
    }
}

class Cursor implements ImplicitlyCopyable {
    readonly block: Block;
    readonly next: uint32;
    readonly begin: uint32;

    constructor(block: Block, next: uint32, begin: uint32) {
        this.block = block;
        this.next = next;
        this.begin = begin;
    }
}

class Otherwise implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly block: Block;

    constructor(start: uint32, block: Block) {
        this.start = start;
        this.block = block;
    }
}

class Join implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly yes: SlotId | null;

    constructor(start: uint32, yes: SlotId | null) {
        this.start = start;
        this.yes = yes;
    }
}

class EndScope implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly scope: ScopeId;
    // The scope is all that its block has.
    readonly whole: boolean;

    constructor(start: uint32, scope: ScopeId, whole: boolean) {
        this.start = start;
        this.scope = scope;
        this.whole = whole;
    }
}

class EndRegion implements ImplicitlyCopyable {}
type Visit = Block | Cursor | Otherwise | Join | EndScope | EndRegion;

// For each list one if it has a release that does something. The rest of a list comes before it.
function working(facts: Facts): Uint32Vector {
    let result = new Uint32Vector(facts.lists.count());
    for (let row: uint32 = 0; row < facts.lists.count(); row += 1) {
        const list = facts.lists.at(new Id<ReleaseList>(row));
        const step = facts.releases.at(list.step);
        const rest = list.rest;
        if (!is<Release>(step) || !step.plain) result.append(1);
        else if (rest === null) result.append(0);
        else {
            const later = result.at(rest.position);
            result.append(later);
        }
    }
    return move(result);
}

// Whether nothing happens on the ways out of the scope.
function quiet(facts: Facts, working: Uint32Vector, scope: ScopeId): boolean {
    const exits = facts.scopes.at(scope);
    for (let position: uint32 = 0; position < exits.count; position += 1) {
        const releases = facts.exits.at(facts.pool.at(exits, position)).releases;
        if (releases !== null && working.at(releases.position) !== 0) return false;
    }
    return true;
}

// Counts operations in execution order. An operation with blocks counts once before them and once after them.
class NestingWalk {
    private access: SlotAccess;
    private readonly working: Uint32Vector;
    private inputs: Inputs;
    private time: uint32;
    // The last operation that can run code with loans of this body.
    private outside: uint32;
    private changed: SlotNumbers;
    // The expression that ends in a temporary: when its first operation starts, and when its last one is over.
    private starts: SlotNumbers;
    private ends: SlotNumbers;
    // The temporary that was written last.
    private last: SlotId | null;
    private nested: mut<SlotNumbers, output>;

    constructor(code: Verified, output: mut<SlotNumbers>) {
        this.working = working(code.facts);
        const count = code.body.rows.slots.count();
        this.access = new SlotAccess(count);
        this.access.operations(code.body.rows);
        this.access.facts(code.body.rows, code.facts);
        this.inputs = new Inputs();
        this.time = 1;
        this.outside = 0;
        this.changed = new SlotNumbers(count);
        this.starts = new SlotNumbers(count);
        this.ends = new SlotNumbers(count);
        this.last = null;
        this.nested = output;
    }

    private lastChange(slot: SlotId): uint32 {
        const written = this.changed.at(slot);
        return this.access.lent.at(slot) !== 0 && this.outside > written ? this.outside : written;
    }

    private candidate(body: BodyRows, slot: SlotId): boolean {
        const role = body.slots.at(slot).role;
        return is<SlotUse>(role) && role.same(temporarySlot) && this.access.reads.at(slot) === 1 && this.access.kept.at(slot) === 0;
    }

    // Nests as many of the last inputs as possible. The result is the time at which the expression of the operation starts.
    private nest(this: mut<NestingWalk>, body: BodyRows, begin: uint32): uint32 {
        const count = this.inputs.count();
        // The last change of an input that the operation reads by itself, for the inputs before each position.
        let limits = new Uint32Vector(count);
        let limit = begin - 1;
        for (let position: uint32 = 0; position < count; position += 1) {
            limits.append(limit);
            const input = this.inputs.at(position);
            if (input.fixed || this.candidate(body, input.slot)) continue;
            const change = this.lastChange(input.slot);
            if (change > limit) limit = change;
        }
        let start = this.time;
        for (let position = count; position > 0; position -= 1) {
            const slot = this.inputs.at(position - 1).slot;
            if (!this.candidate(body, slot)) continue;
            if (this.ends.at(slot) !== start || this.starts.at(slot) <= limits.at(position - 1)) return start;
            this.nested.set(slot, 1);
            start = this.starts.at(slot);
        }
        return start;
    }

    // Remembers what the operation can change.
    private effect(this: mut<NestingWalk>, code: Verified, id: OperationId, operation: Operation): void {
        if (is<Call | Await | Yield | Advance>(operation)) this.outside = this.time;
        if (!is<Write>(operation)) return;
        const root = code.body.rows.places.at(operation.place).root;
        if (is<Id<Slot>>(root)) this.changed.set(root, this.time);
        // The release of the previous value can run a hook.
        if (code.facts.operations.at(id).previous !== null) this.outside = this.time;
    }

    private join(this: mut<NestingWalk>, visit: Join, no: SlotId | null): void {
        this.time += 1;
        const yes = visit.yes;
        if (yes === null || no === null || !yes.same(no) || this.access.writes.at(yes) !== 2) return;
        this.write(yes, visit.start);
    }

    // The expression that ends here gives the temporary its value.
    private write(this: mut<NestingWalk>, slot: SlotId, start: uint32): void {
        this.starts.set(slot, start);
        this.ends.set(slot, this.time);
        this.last = slot;
    }

    // The temporary that a branch ends with goes on, and so does the one of the last operation.
    private close(this: mut<NestingWalk>, facts: Facts, visit: EndScope, value: SlotId | null): SlotId | null {
        const slot = this.last;
        const end = this.time;
        this.time += 1;
        if (!quiet(facts, this.working, visit.scope)) return null;
        if (slot !== null && this.ends.at(slot) === end) {
            const start = this.starts.at(slot);
            this.write(slot, start === visit.start + 1 ? visit.start : start);
        }
        return visit.whole ? value : null;
    }

    // A branch is an expression only if all its operations feed its last write.
    private result(rows: BodyRows, operation: Operation): SlotId | null {
        if (!is<Write>(operation)) return null;
        const place = rows.places.at(operation.place);
        const root = place.root;
        return is<Id<Slot>>(root) && place.steps.count === 0 ? root : null;
    }

    private schedule(stack: mut<List<Visit>>, operation: Operation, start: uint32, whole: boolean): void {
        if (is<Choose>(operation)) {
            appendRow<Visit>(stack, new Otherwise(start, operation.no));
            appendRow<Visit>(stack, operation.yes);
        } else if (is<Scope>(operation)) {
            appendRow<Visit>(stack, new EndScope(start, operation.mark, whole));
            appendRow<Visit>(stack, operation.body);
        } else if (is<Advance>(operation)) {
            appendRow<Visit>(stack, new EndRegion());
            appendRow<Visit>(stack, operation.end);
        } else if (is<Loop>(operation)) {
            appendRow<Visit>(stack, new EndRegion());
            appendRow<Visit>(stack, operation.step);
            appendRow<Visit>(stack, operation.body);
        } else if (is<Protect>(operation)) {
            appendRow<Visit>(stack, new EndRegion());
            const finalizer = operation.finalizer;
            if (finalizer !== null) appendRow<Visit>(stack, finalizer.body);
            const handler = operation.handler;
            if (handler !== null) appendRow<Visit>(stack, handler.body);
            appendRow<Visit>(stack, operation.body);
        }
    }

    private step(this: mut<NestingWalk>, code: Verified, stack: mut<List<Visit>>, cursor: Cursor): SlotId | null {
        const rows: borrow<BodyRows> = code.body.rows;
        const id = rows.operation(cursor.block, cursor.next);
        const operation = rows.operations.at(id).operation;
        const next = cursor.next + 1;
        if (next < cursor.block.count) appendRow<Visit>(stack, new Cursor(cursor.block, next, cursor.begin));
        if (is<Pin>(operation) || is<Unpin>(operation)) return null;
        this.inputs.read(rows, operation);
        const start = this.nest(rows, cursor.begin);
        this.effect(code, id, operation);
        this.time += 1;
        const whole = start === cursor.begin;
        this.schedule(stack, operation, start, whole && next === cursor.block.count);
        const filled = this.result(rows, operation);
        const result = filled !== null && code.facts.operations.at(id).previous === null ? filled : resultOf(operation);
        // The step of a sequence is no expression.
        const steps = is<Advance>(operation);
        if (!steps && result !== null && this.access.writes.at(result) === 1) this.write(result, start);
        return whole ? filled : null;
    }

    run(this: mut<NestingWalk>, code: Verified): void {
        let stack = createList<Visit>();
        appendRow<Visit>(stack, code.body.root);
        let value: SlotId | null = null;
        while (rowCount(stack) !== 0) {
            const visit = popRow(stack);
            if (is<Cursor>(visit)) {
                value = this.step(code, stack, visit);
                continue;
            }
            if (is<Block>(visit)) {
                if (visit.count !== 0) appendRow<Visit>(stack, new Cursor(visit, 0, this.time));
            } else if (is<Otherwise>(visit)) {
                appendRow<Visit>(stack, new Join(visit.start, value));
                appendRow<Visit>(stack, visit.block);
            } else if (is<EndScope>(visit)) {
                value = this.close(code.facts, visit, value);
                continue;
            } else if (is<Join>(visit)) this.join(visit, value);
            else this.time += 1;
            value = null;
        }
    }
}

export class Nesting {
    private readonly decisions: SlotNumbers;

    constructor(code: Verified) {
        let decisions = new SlotNumbers(code.body.rows.slots.count());
        let walk = new NestingWalk(code, decisions);
        walk.run(code);
        this.decisions = move(decisions);
    }

    // Can the operation that writes this temporary be written at the use of it?
    nests(slot: SlotId): boolean { return this.decisions.at(slot) !== 0; }
}
