import { Id } from "../../base/identity/id.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Block } from "../../core/storage/block.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { Call } from "../../core/operations/call.js";
import { Advance, Await, Choose, Loop, Protect, Scope, Yield } from "../../core/operations/control.js";
import { Inputs, resultOf } from "../../core/bodies/inputs.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { Operation, OperationId } from "../../core/operations/operation.js";
import { Release, type ReleaseList } from "../../core/bodies/release.js";
import { type Slot, type SlotId, SlotUse, temporarySlot } from "../../core/storage/slot.js";
import { Pin, Unpin, Write } from "../../core/operations/transfer.js";
import type { Facts, Verified } from "../../core/bodies/verified.js";
import { type borrow, is, move, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, rowCount, type List } from "../../platform/list.js";
import { LateReads } from "./late-reads.js";
import { Moment, type ReadRule } from "./read-rule.js";
import { lentSlots, SlotAccess, SlotNumbers } from "./slot-access.js";
import type { TypeContents } from "../types/type-contents.js";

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
    private readonly lent: Uint32Vector;
    private rule: mut<ReadRule, rule>;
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

    constructor(code: Verified, rule: mut<ReadRule>, output: mut<SlotNumbers>) {
        this.working = working(code.facts);
        const count = code.body.rows.slots.count();
        this.access = new SlotAccess(count);
        this.lent = lentSlots(code.body.rows);
        this.rule = rule;
        this.access.operations(code.body.rows);
        this.access.facts(code.body.rows, code.facts);
        this.access.spare(code.body.rows);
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
        return this.lent.at(slot.position) !== 0 && this.outside > written ? this.outside : written;
    }

    private candidate(body: BodyRows, slot: SlotId): boolean {
        const role = body.slots.at(slot).role;
        return is<SlotUse>(role) && role.same(temporarySlot) && this.access.reads.at(slot) === 1 && this.access.kept.at(slot) === 0;
    }

    // Nests as many of the last inputs as possible. The result is the time at which the expression of the operation starts.
    private nest(this: mut<NestingWalk>, body: BodyRows, begin: uint32, use: Moment): uint32 {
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
            if (!this.rule.settled(body, slot, use)) return start;
            this.nested.set(slot, 1);
            this.rule.nest(slot);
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
    private close(this: mut<NestingWalk>, code: Verified, visit: EndScope, value: SlotId | null): SlotId | null {
        const slot = this.last;
        const end = this.time;
        this.time += 1;
        if (!quiet(code.facts, this.working, visit.scope)) return null;
        if (slot !== null && this.ends.at(slot) === end) {
            const start = this.starts.at(slot);
            this.rule.leave(code.body.rows, slot, visit.scope);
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
        if (is<Pin>(operation) || is<Unpin>(operation) || this.access.spares(id)) return null;
        this.inputs.read(rows, operation);
        const moment = new Moment(operation, this.time, code.facts.operations.at(id).previous !== null);
        const start = this.nest(rows, cursor.begin, moment);
        this.effect(code, id, operation);
        this.rule.run(rows, moment);
        this.time += 1;
        const whole = start === cursor.begin;
        this.schedule(stack, operation, start, whole && next === cursor.block.count);
        const filled = this.result(rows, operation);
        const result = filled !== null && code.facts.operations.at(id).previous === null ? filled : resultOf(operation);
        // The step of a sequence is no expression.
        if (result !== null && !is<Advance>(operation)) {
            this.rule.fill(rows, result, moment);
            if (this.access.writes.at(result) === 1) this.write(result, start);
        }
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
                value = this.close(code, visit, value);
                continue;
            } else if (is<Join>(visit)) this.join(visit, value);
            else this.time += 1;
            value = null;
        }
    }

    // Takes the answers about the slots out of the walk.
    finish(this: owned<NestingWalk>): SlotAccess {
        const none = new SlotAccess(0);
        const access = move(this.access);
        this.access = move(none);
        return move(access);
    }
}

// A target that reads each input before it evaluates the next one. What the operations between them can change is known then.
class EarlyReads implements ReadRule {
    constructor() {}
    settled(_body: BodyRows, _slot: SlotId, _use: Moment): boolean { return true; }
    fill(this: mut<EarlyReads>, _body: BodyRows, _slot: SlotId, _by: Moment): void {}
    nest(this: mut<EarlyReads>, _slot: SlotId): void {}
    run(this: mut<EarlyReads>, _body: BodyRows, _by: Moment): void {}
    leave(this: mut<EarlyReads>, _body: BodyRows, _slot: SlotId, _scope: ScopeId): void {}
}

function decide(code: Verified, rule: mut<ReadRule>): Nesting {
    let decisions = new SlotNumbers(code.body.rows.slots.count());
    let walk = new NestingWalk(code, rule, decisions);
    walk.run(code);
    const access = move(walk).finish();
    return new Nesting(move(decisions), move(access));
}

export class Nesting {
    private readonly decisions: SlotNumbers;
    private readonly access: SlotAccess;

    constructor(decisions: owned<SlotNumbers>, access: owned<SlotAccess>) {
        this.decisions = move(decisions);
        this.access = move(access);
    }

    // Can the operation that writes this temporary be written at the use of it?
    nests(slot: SlotId): boolean { return this.decisions.at(slot) !== 0; }
    // Does nobody use what this operation computes? Then a target has nothing for it.
    spares(id: OperationId): boolean { return this.access.spares(id); }
}

// For a target that evaluates and reads the inputs of an operation from left to right.
export function nesting(code: Verified): Nesting {
    let rule: ReadRule = new EarlyReads();
    return decide(code, rule);
}

// For a target that passes places and reads them when the operation runs. The answer is right in both orders, so it also
// holds for a target that does so for some types only.
export function lateNesting(contents: TypeContents, code: Verified): Nesting {
    let rule: ReadRule = new LateReads(contents, code.body.rows);
    return decide(code, rule);
}
