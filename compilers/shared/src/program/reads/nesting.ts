import { Id } from "../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Block } from "../../core/storage/block.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { Call } from "../../core/operations/call.js";
import {
    Advance,
    Await,
    Choose,
    Leave,
    ReturnExit,
    Loop,
    Protect,
    Scope,
    Yield,
} from "../../core/operations/control.js";
import { Inputs, SlotInput, resultOf } from "../../core/bodies/inputs.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { Operation, OperationId, OperationRow } from "../../core/operations/operation.js";
import { StartChanges } from "../rows/outline.js";
import { type Action, FirstStore, RunEnd, Possible, Replace } from "../../core/bodies/release.js";
import { type Slot, type SlotId, SlotUse, temporarySlot, resultSlot } from "../../core/storage/slot.js";
import { Pin, Unpin, Write } from "../../core/operations/transfer.js";
import { type Verified, usePut } from "../../core/bodies/verified.js";
import { type borrow, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, exchangeRow, type List } from "../../platform/list.js";
import { LateReads } from "./late-reads.js";
import { Moment, type Original, Sources, type ReadRule } from "./read-rule.js";
import { lentSlots, SlotAccess, SlotNumbers } from "./slot-access.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Pool } from "../../core/storage/pool.js";
export { Original } from "./read-rule.js";
import type { Run, ReadPool } from "../../core/storage/run.js";
import { Begin } from "../../core/operations/build.js";
import { suspends } from "../../core/bodies/walk.js";

class Reads implements ImplicitlyCopyable {
    readonly delayed: boolean;
    constructor(delayed: boolean) {
        this.delayed = delayed;
    }
}
export type { Reads };
export const ordered = new Reads(false);
export const late = new Reads(true);

export class Site implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly order: uint32;
    constructor(operation: OperationId, order: uint32) {
        this.operation = operation;
        this.order = order;
    }
}

export class At implements ImplicitlyCopyable {
    readonly producer: OperationId;
    readonly here: boolean;
    readonly original: Original | null;
    constructor(producer: OperationId, here: boolean, original: Original | null) {
        this.producer = producer;
        this.here = here;
        this.original = original;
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
    readonly id: OperationId;
    readonly start: uint32;
    readonly block: Block;

    constructor(id: OperationId, start: uint32, block: Block) {
        this.id = id;
        this.start = start;
        this.block = block;
    }
}

class Join implements ImplicitlyCopyable {
    readonly id: OperationId;
    readonly start: uint32;
    readonly yes: SlotId | null;

    constructor(id: OperationId, start: uint32, yes: SlotId | null) {
        this.id = id;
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

function working(code: Verified): Uint32Vector {
    let result = zeros(code.body.rows.scopes.count());
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const action = code.action(new Id<Action>(i));
        const work = action.work;
        if (!is<RunEnd>(work) || !code.release(work.step).plain) {
            result.replace(action.scope.position, 1);
        }
    }
    return move(result);
}

function replaces(code: Verified, id: OperationId): boolean {
    const starts = code.starts(id);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = code.at(starts, i);
        if (!is<Replace>(code.start(start).site) || !is<Possible>(code.answer(start))) {
            continue;
        }
        if (!is<FirstStore>(code.replaced(start))) {
            return true;
        }
    }
    return false;
}

class Results {
    private links: PairIndex;
    private answers: List<At>;
    pool: Pool<ReadPool>;

    constructor() {
        this.links = new PairIndex();
        this.answers = createList<At>();
        this.pool = new Pool<ReadPool>();
    }

    set(this: mut<Results>, id: OperationId, order: uint32, answer: At): void {
        this.links.insert(id.position, order, rowCount(this.answers));
        appendRow(this.answers, answer);
    }

    // Source substitution is independent of timing. Preserve a grant
    // even when the input cannot move into its parent's expression.
    observe(this: mut<Results>, code: Verified, access: SlotAccess): void {
        let sources = new Sources(code, access);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const uses = code.uses(id);
            if (access.spares(id)) {
                continue;
            }
            for (let j: uint32 = 0; j < uses.count; j += 1) {
                const use = code.use(code.at(uses, j));
                if (use.action.same(usePut)) {
                    continue;
                }
                const original = sources.observe(id, use, this.pool);
                if (original === null) {
                    continue;
                }
                const previous = this.at(new Site(id, use.order));
                const producer = original.producer;
                const answer = new At(producer, previous !== null && previous.here, original.source);
                const pos = rowCount(this.answers);
                const prior = this.links.insert(id.position, use.order, pos);
                if (prior === null) {
                    appendRow(this.answers, answer);
                } else {
                    exchangeRow(this.answers, prior, answer);
                }
            }
        }
    }

    at(site: Site): At | null {
        const index = this.links.lookup(site.operation.position, site.order);
        return index === null ? null : rowAt(this.answers, index);
    }
}

// Counts operations in execution order. An operation with blocks counts once before them and once after them.
class NestingWalk {
    private readonly access: borrow<SlotAccess, access>;
    private readonly lent: Uint32Vector;
    private rule: mut<ReadRule, rule>;
    private readonly working: Uint32Vector;
    private producers: SlotNumbers;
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
    private nested: mut<Results, output>;

    constructor(code: Verified, rule: mut<ReadRule>, output: mut<Results>, access: SlotAccess) {
        this.working = working(code);
        const count = code.body.rows.slots.count();
        this.access = access;
        this.lent = lentSlots(code.body.rows);
        this.rule = rule;
        this.producers = new SlotNumbers(count);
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

    private candidate(body: BodyRows, slot: SlotId, use: Moment): boolean {
        const role = body.slots.at(slot).role;
        if (!is<SlotUse>(role) || !this.access.sole(slot)) {
            return false;
        }
        if (role.same(temporarySlot)) {
            return true;
        }
        const op = use.operation;
        return role.same(resultSlot) && is<Leave>(op) && is<ReturnExit>(op.exit);
    }

    // The prefix limit accounts for earlier operands that would otherwise
    // observe a change made by an expression grouped on their right.
    private nest(this: mut<NestingWalk>, code: Verified, id: OperationId, begin: uint32, use: Moment): uint32 {
        const body: borrow<BodyRows> = code.body.rows;
        // Save the base address before evaluating its selectors. Its final
        // use is numbered after those selectors in the published uses.
        this.inputs.read(body, use.operation);
        const op = use.operation;
        if (is<Leave>(op) && is<ReturnExit>(op.exit) && this.inputs.count() === 0) {
            const value = op.exit.value;
            if (value !== null) {
                this.inputs.input(new SlotInput(value, false, true, null));
            }
        }
        const count = this.inputs.count();
        let limits = new Uint32Vector(count);
        let limit = begin - 1;
        for (let position: uint32 = 0; position < count; position += 1) {
            limits.append(limit);
            const input = this.inputs.at(position);
            if (input.fixed || this.candidate(body, input.slot, use)) {
                continue;
            }
            const change = this.lastChange(input.slot);
            if (change > limit) {
                limit = change;
            }
        }
        let start = this.time;
        for (let position = count; position > 0; position -= 1) {
            const slot = this.inputs.at(position - 1).slot;
            if (!this.candidate(body, slot, use)) {
                continue;
            }
            if (this.ends.at(slot) !== start || this.starts.at(slot) <= limits.at(position - 1)) {
                break;
            }
            if (!this.rule.settled(body, slot, use)) {
                break;
            }
            const source = new Id<OperationRow>(this.producers.at(slot));
            this.nested.set(id, this.access.order.at(slot), new At(source, true, null));
            this.rule.nest(slot);
            start = this.starts.at(slot);
        }
        return start;
    }

    // Remembers what the operation can change.
    private effect(this: mut<NestingWalk>, code: Verified, id: OperationId, operation: Operation): void {
        if (is<Call | Await | Yield | Advance>(operation)) {
            this.outside = this.time;
        }
        if (!is<Write>(operation)) {
            return;
        }
        const root = code.body.rows.places.at(operation.place).root;
        if (is<Id<Slot>>(root)) {
            this.changed.set(root, this.time);
        }
        // The release of the previous value can run a hook.
        if (replaces(code, id)) {
            this.outside = this.time;
        }
    }

    private join(this: mut<NestingWalk>, visit: Join, no: SlotId | null): void {
        this.time += 1;
        const yes = visit.yes;
        if (yes === null || no === null || !yes.same(no) || this.access.writes.at(yes) !== 2) {
            return;
        }
        this.write(yes, visit.start, visit.id);
    }

    // The expression that ends here gives the temporary its value.
    private write(this: mut<NestingWalk>, slot: SlotId, start: uint32, id: OperationId): void {
        this.producers.set(slot, id.position);
        this.starts.set(slot, start);
        this.ends.set(slot, this.time);
        this.last = slot;
    }

    // The temporary that a branch ends with goes on, and so does the one of the last operation.
    private close(this: mut<NestingWalk>, code: Verified, visit: EndScope, value: SlotId | null): SlotId | null {
        const slot = this.last;
        const end = this.time;
        this.time += 1;
        if (this.working.at(visit.scope.position) !== 0) {
            return null;
        }
        if (slot !== null && this.ends.at(slot) === end) {
            const start = this.starts.at(slot);
            this.rule.leave(code.body.rows, slot, visit.scope);
            const producer = new Id<OperationRow>(this.producers.at(slot));
            this.write(slot, start === visit.start + 1 ? visit.start : start, producer);
        }
        return visit.whole ? value : null;
    }

    // A branch is an expression only if all its operations feed its last write.
    private result(rows: BodyRows, operation: Operation): SlotId | null {
        if (!is<Write>(operation)) {
            return null;
        }
        const place = rows.places.at(operation.place);
        const root = place.root;
        return is<Id<Slot>>(root) && place.steps.count === 0 ? root : null;
    }

    private schedule(
        stack: mut<List<Visit>>,
        id: OperationId,
        operation: Operation,
        start: uint32,
        whole: boolean,
    ): void {
        if (is<Choose>(operation)) {
            appendRow<Visit>(stack, new Otherwise(id, start, operation.no));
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
            if (finalizer !== null) {
                appendRow<Visit>(stack, finalizer.body);
            }
            const handler = operation.handler;
            if (handler !== null) {
                appendRow<Visit>(stack, handler.body);
            }
            appendRow<Visit>(stack, operation.body);
        }
    }

    private step(this: mut<NestingWalk>, code: Verified, stack: mut<List<Visit>>, cursor: Cursor): SlotId | null {
        const rows: borrow<BodyRows> = code.body.rows;
        const id = rows.operation(cursor.block, cursor.next);
        const operation = rows.operations.at(id).operation;
        const next = cursor.next + 1;
        if (next < cursor.block.count) {
            appendRow<Visit>(stack, new Cursor(cursor.block, next, cursor.begin));
        }
        if (is<Pin>(operation) || is<Unpin>(operation) || this.access.spares(id)) {
            return null;
        }
        const moment = new Moment(operation, this.time, replaces(code, id));
        const start = this.nest(code, id, cursor.begin, moment);
        this.effect(code, id, operation);
        this.rule.run(rows, moment);
        this.time += 1;
        const whole = start === cursor.begin;
        this.schedule(stack, id, operation, start, whole && next === cursor.block.count);
        const filled = this.result(rows, operation);
        const result = filled !== null && !moment.releases ? filled : resultOf(operation);
        // The step of a sequence is no expression.
        if (result !== null && !is<Advance | Begin>(operation) && !suspends(operation)) {
            this.rule.fill(rows, result, moment);
            if (this.access.writes.at(result) === 1) {
                this.write(result, start, id);
            }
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
                if (visit.count !== 0) {
                    appendRow<Visit>(stack, new Cursor(visit, 0, this.time));
                }
            } else if (is<Otherwise>(visit)) {
                appendRow<Visit>(stack, new Join(visit.id, visit.start, value));
                appendRow<Visit>(stack, visit.block);
            } else if (is<EndScope>(visit)) {
                value = this.close(code, visit, value);
                continue;
            } else if (is<Join>(visit)) {
                this.join(visit, value);
            } else {
                this.time += 1;
            }
            value = null;
        }
    }
}

// A target that reads each input before it evaluates the next one. What the operations between them can change is known then.
class EarlyReads implements ReadRule {
    constructor() {}
    settled(_body: BodyRows, _slot: SlotId, _use: Moment): boolean {
        return true;
    }
    fill(this: mut<EarlyReads>, _body: BodyRows, _slot: SlotId, _by: Moment): void {}
    nest(this: mut<EarlyReads>, _slot: SlotId): void {}
    run(this: mut<EarlyReads>, _body: BodyRows, _by: Moment): void {}
    leave(this: mut<EarlyReads>, _body: BodyRows, _slot: SlotId, _scope: ScopeId): void {}
}

export class Nesting {
    readonly changes: StartChanges;
    private readonly answers: Results;
    private readonly access: SlotAccess;

    constructor(code: Verified, reads: Reads) {
        this.changes = new StartChanges(code);
        let rule: ReadRule = reads.delayed ? new LateReads(code) : new EarlyReads();
        let output = new Results();
        this.access = new SlotAccess(code);
        let walk = new NestingWalk(code, rule, output, this.access);
        walk.run(code);
        output.observe(code, this.access);
        this.answers = move(output);
    }

    at(site: Site): At | null {
        return this.answers.at(site);
    }
    via(run: Run<OperationRow, ReadPool>, index: uint32): OperationId {
        return this.answers.pool.at(run, index);
    }
    spares(id: OperationId): boolean {
        return this.access.spares(id);
    }
}

export function nesting(code: Verified, reads: Reads): Nesting {
    return new Nesting(code, reads);
}
