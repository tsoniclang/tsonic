import type { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Uint32Vector, zeros } from "../base/uint32-vector.js";
import type { Block } from "../core/block.js";
import type { Body, BodyRows } from "../core/body.js";
import { Not, Test } from "../core/compute.js";
import { type Constant, ScalarConstant, StaticConstant } from "../core/constant.js";
import { Advance, BreakExit, Choose, ContinueExit, type Exit, Leave, Loop, Protect, Scope } from "../core/control.js";
import { Inputs, resultOf } from "../core/inputs.js";
import type { Operation, OperationId, OperationRow } from "../core/operation.js";
import { type Operand, type PlaceId, type Taken } from "../core/place.js";
import { isTemporary, Slot, type SlotId } from "../core/slot.js";
import { Borrow, Copy, Move, Write } from "../core/transfer.js";
import { blocksOf } from "../core/walk.js";
import type { Reports } from "../diagnostics/reports.js";
import { type borrow, is, type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import { kindBoolean } from "../types/domains.js";
import type { TypeId } from "../types/type-rows.js";
import type { Scalar } from "../types/value.js";

// What is known of a truth value before the program runs. Nothing has written it yet, or it is one of the others.
const unwritten: uint32 = 0;
export const surelyTrue: uint32 = 1;
export const surelyFalse: uint32 = 2;
export const undecided: uint32 = 3;

// Answers with the closed types. Null if the work is refused.
export interface Question {
    test(this: mut<this>, rows: BodyRows, row: Test, reports: mut<Reports>): uint32 | null;
    // The truth value of a type parameter that stands for one.
    term(this: mut<this>, term: TypeId, reports: mut<Reports>): Scalar | null;
}

export function truthOf(value: Scalar): uint32 {
    if (!value.kind.same(kindBoolean)) return undecided;
    return value.bits.low === 0 ? surelyFalse : surelyTrue;
}

// The operations of a body that are left, and what each block then contains.
export class Kept {
    private marks: Uint32Vector;
    // One more than the first list of an operation with blocks. The root block has the list 0.
    private firsts: Uint32Vector;
    lists: List<IdList<OperationRow>>;
    count: uint32;

    constructor(operations: uint32) {
        this.marks = zeros(operations);
        this.firsts = zeros(operations);
        this.lists = createList<IdList<OperationRow>>();
        this.count = 0;
        appendRow(this.lists, new IdList<OperationRow>());
    }

    has(id: OperationId): boolean { return this.marks.at(id.position) !== 0; }

    keep(this: mut<Kept>, id: OperationId, list: uint32): void {
        this.marks.replace(id.position, 1);
        this.count += 1;
        editRow(this.lists, list).append(id);
    }

    // The lists still name it. Whoever reads them asks `has`.
    drop(this: mut<Kept>, id: OperationId): void {
        this.marks.replace(id.position, 0);
        this.count -= 1;
    }

    // Returns the list of the first block.
    open(this: mut<Kept>, id: OperationId, blocks: uint32): uint32 {
        const first = rowCount(this.lists);
        this.firsts.replace(id.position, first + 1);
        for (let part: uint32 = 0; part < blocks; part += 1) appendRow(this.lists, new IdList<OperationRow>());
        return first;
    }

    list(id: OperationId, part: uint32): uint32 { return this.firsts.at(id.position) - 1 + part; }
}

// All operations, for a body whose source is still to be checked.
export function allOf(body: Body): Kept {
    let kept = new Kept(body.rows.operations.count());
    let blocks = createList<Block>();
    appendRow(blocks, body.root);
    for (let next: uint32 = 0; next < rowCount(blocks); next += 1) {
        const block: Block = rowAt(blocks, next);
        for (let position: uint32 = 0; position < block.count; position += 1) {
            const id = body.rows.operation(block, position);
            kept.keep(id, next);
            const inside = blocksOf(body.rows.operations.at(id).operation);
            if (rowCount(inside) === 0) continue;
            kept.open(id, rowCount(inside));
            for (let part: uint32 = 0; part < rowCount(inside); part += 1) appendRow(blocks, rowAt(inside, part));
        }
    }
    return move(kept);
}

// A block that the walk is in. The side of a decided choice has no owner and writes to the list of the block around it.
class Level implements ImplicitlyCopyable {
    readonly block: Block;
    readonly list: uint32;
    readonly owner: OperationId | null;
    readonly part: uint32;

    constructor(block: Block, list: uint32, owner: OperationId | null, part: uint32) {
        this.block = block;
        this.list = list;
        this.owner = owner;
        this.part = part;
    }
}

// The slot, if the place is all of it.
function whole(rows: BodyRows, id: PlaceId): SlotId | null {
    const place = rows.places.at(id);
    const root = place.root;
    return is<Id<Slot>>(root) && place.steps.count === 0 ? root : null;
}

// Follows the blocks of a verified body in the order in which they run. `ends` has a one for each operation that never
// completes.
class Walk {
    private readonly rows: borrow<BodyRows, rows>;
    private readonly ends: borrow<Uint32Vector, ends>;
    private readonly constants: borrow<Arena<Constant>, constants>;
    kept: Kept;
    // What each slot holds, if it is a truth value without a name.
    truths: Uint32Vector;
    private levels: List<Level>;
    // The operation behind which each level goes on, and one for a level that has ended.
    private positions: Uint32Vector;
    private ended: Uint32Vector;
    // One for each list of a block that does not complete.
    private closed: Uint32Vector;
    // One for each loop with a `break` or a `continue` that can run.
    private broken: Uint32Vector;
    private continued: Uint32Vector;

    constructor(rows: BodyRows, ends: Uint32Vector, constants: Arena<Constant>) {
        this.rows = rows;
        this.ends = ends;
        this.constants = constants;
        this.kept = new Kept(rows.operations.count());
        this.truths = zeros(rows.slots.count());
        this.levels = createList<Level>();
        this.positions = new Uint32Vector(0xffff_ffff);
        this.ended = new Uint32Vector(0xffff_ffff);
        this.closed = new Uint32Vector(0xffff_ffff);
        this.broken = zeros(rows.loops.count());
        this.continued = zeros(rows.loops.count());
    }

    private enter(this: mut<Walk>, level: Level): void {
        appendRow(this.levels, level);
        this.positions.append(0);
        this.ended.append(0);
    }

    private end(this: mut<Walk>): void {
        const last = this.ended.count() - 1;
        this.ended.replace(last, 1);
    }

    private note(this: mut<Walk>, slot: SlotId, truth: uint32): void {
        const row = this.rows.slots.at(slot);
        const known = this.truths.at(slot.position);
        const plain = isTemporary(row) && row.content.owned();
        this.truths.replace(slot.position, plain && (known === unwritten || known === truth) ? truth : undecided);
    }

    private held(slot: SlotId): uint32 {
        const known = this.truths.at(slot.position);
        return known === unwritten ? undecided : known;
    }

    private constant<Q extends Question>(question: mut<Q>, id: Id<Constant>, reports: mut<Reports>): uint32 {
        const row = this.constants.at(id);
        if (is<ScalarConstant>(row)) return truthOf(row.value);
        if (!is<StaticConstant>(row)) return undecided;
        const value = question.term(row.term, reports);
        return value === null ? undecided : truthOf(value);
    }

    private taken<Q extends Question>(question: mut<Q>, value: Taken, reports: mut<Reports>): uint32 {
        return is<Id<Constant>>(value) ? this.constant(question, value, reports) : this.held(value);
    }

    private operand<Q extends Question>(question: mut<Q>, value: Operand, reports: mut<Reports>): uint32 {
        if (is<Id<Constant>>(value)) return this.constant(question, value, reports);
        const slot = whole(this.rows, value);
        return slot === null ? undecided : this.held(slot);
    }

    private pass<Q extends Question>(this: mut<Walk>, question: mut<Q>, place: Operand, result: SlotId, reports: mut<Reports>): void {
        const value = this.operand(question, place, reports);
        this.note(result, value);
    }

    // What the operation says about the slots that it fills. False if the work is refused.
    private learn<Q extends Question>(this: mut<Walk>, question: mut<Q>, operation: Operation, reports: mut<Reports>): boolean {
        if (is<Test>(operation)) {
            const answer = question.test(this.rows, operation, reports);
            if (answer === null) return false;
            this.note(operation.result, answer);
        } else if (is<Not>(operation)) {
            const inner = this.operand(question, operation.operand, reports);
            this.note(operation.result, inner === undecided ? undecided : inner === surelyTrue ? surelyFalse : surelyTrue);
        } else if (is<Write>(operation)) {
            const slot = whole(this.rows, operation.place);
            const value = this.taken(question, operation.value, reports);
            if (slot !== null) this.note(slot, value);
        } else if (is<Copy>(operation)) this.pass(question, operation.place, operation.result, reports);
        else if (is<Move>(operation)) this.pass(question, operation.place, operation.result, reports);
        else {
            const slot = resultOf(operation);
            if (slot !== null) this.note(slot, undecided);
            const lent = is<Borrow>(operation) && operation.access.mutable() ? whole(this.rows, operation.place) : null;
            if (lent !== null) this.note(lent, undecided);
        }
        return !reports.stopped();
    }

    private leave(this: mut<Walk>, exit: Exit): void {
        if (is<BreakExit>(exit)) this.broken.replace(exit.loop.position, 1);
        else if (is<ContinueExit>(exit)) this.continued.replace(exit.loop.position, 1);
    }

    private step<Q extends Question>(this: mut<Walk>, question: mut<Q>, level: Level, id: OperationId,
        reports: mut<Reports>): boolean {
        const operation: Operation = this.rows.operations.at(id).operation;
        if (is<Choose>(operation)) {
            const answer = this.operand(question, operation.test, reports);
            if (reports.stopped()) return false;
            if (answer !== undecided) {
                this.enter(new Level(answer === surelyTrue ? operation.yes : operation.no, level.list, null, 0));
                return true;
            }
        }
        this.kept.keep(id, level.list);
        if (!this.learn(question, operation, reports)) return false;
        if (is<Leave>(operation)) this.leave(operation.exit);
        const blocks = blocksOf(operation);
        if (rowCount(blocks) !== 0) {
            const first = this.kept.open(id, rowCount(blocks));
            this.enter(new Level(rowAt(blocks, 0), first, id, 0));
        } else if (this.ends.at(id.position) !== 0) this.end();
        return true;
    }

    // Whether control gets past an operation, once its blocks are known.
    private completes(operation: Operation, first: uint32): boolean {
        if (is<Scope>(operation)) return this.closed.at(first) === 0;
        if (is<Choose>(operation)) return this.closed.at(first) === 0 || this.closed.at(first + 1) === 0;
        if (is<Loop>(operation)) return this.broken.at(operation.mark.position) !== 0;
        if (is<Protect>(operation)) {
            const handler: uint32 = operation.handler === null ? 0 : 1;
            if (operation.finalizer !== null && this.closed.at(first + 1 + handler) !== 0) return false;
            return this.closed.at(first) === 0 || (handler !== 0 && this.closed.at(first + 1) === 0);
        }
        return is<Advance>(operation);
    }

    // The step of a loop runs after the body and after a `continue`.
    private follows(operation: Operation, body: uint32): boolean {
        return !is<Loop>(operation) || this.closed.at(body) === 0 || this.continued.at(operation.mark.position) !== 0;
    }

    private close(this: mut<Walk>): void {
        const level = popRow(this.levels);
        this.positions.pop();
        const ended = this.ended.pop();
        const owner = level.owner;
        if (owner === null) {
            if (ended !== 0 && rowCount(this.levels) !== 0) this.end();
            return;
        }
        this.closed.extend(level.list + 1);
        this.closed.replace(level.list, ended);
        const operation: Operation = this.rows.operations.at(owner).operation;
        const blocks = blocksOf(operation);
        const next = level.part + 1;
        if (next < rowCount(blocks) && this.follows(operation, level.list)) {
            this.enter(new Level(rowAt(blocks, next), level.list + 1, owner, next));
            return;
        }
        this.closed.extend(level.list + (rowCount(blocks) - level.part));
        if (this.ends.at(owner.position) !== 0 || !this.completes(operation, level.list - level.part)) this.end();
    }

    // False if the work is refused.
    run<Q extends Question>(this: mut<Walk>, question: mut<Q>, root: Block, reports: mut<Reports>): boolean {
        this.enter(new Level(root, 0, null, 0));
        while (rowCount(this.levels) !== 0) {
            const last = rowCount(this.levels) - 1;
            const level: Level = rowAt(this.levels, last);
            const position = this.positions.at(last);
            if (position === level.block.count || this.ended.at(last) !== 0) {
                this.close();
                continue;
            }
            this.positions.replace(last, position + 1);
            const id = this.rows.operation(level.block, position);
            if (!this.step(question, level, id, reports)) return false;
        }
        return true;
    }

    // The slot of a decided truth value that this operation fills and does nothing else.
    private answers(operation: Operation): SlotId | null {
        const slot = is<Test>(operation) ? operation.result : is<Not>(operation) ? operation.result
            : is<Copy>(operation) ? operation.result : is<Move>(operation) ? operation.result
            : is<Write>(operation) ? whole(this.rows, operation.place) : null;
        if (slot === null) return null;
        const known = this.held(slot);
        return known === surelyTrue || known === surelyFalse ? slot : null;
    }

    // Leaves out what only computed an answer that nobody reads any more. An operation is numbered before those that read it.
    finish(this: owned<Walk>): Kept {
        let read = zeros(this.rows.slots.count());
        let inputs = new Inputs();
        for (let next = this.rows.operations.count(); next > 0; next -= 1) {
            const id = new Id<OperationRow>(next - 1);
            if (!this.kept.has(id)) continue;
            const operation: Operation = this.rows.operations.at(id).operation;
            const slot = this.answers(operation);
            if (slot !== null && read.at(slot.position) === 0) {
                this.kept.drop(id);
                continue;
            }
            inputs.read(this.rows, operation);
            for (let i: uint32 = 0; i < inputs.count(); i += 1) read.replace(inputs.at(i).slot.position, 1);
        }
        const empty = new Kept(0);
        const kept = move(this.kept);
        this.kept = move(empty);
        return move(kept);
    }
}

// The operations that can run. Null if the work is refused.
export function active<Q extends Question>(question: mut<Q>, body: Body, ends: Uint32Vector, constants: Arena<Constant>,
    reports: mut<Reports>): Kept | null {
    let walk = new Walk(body.rows, ends, constants);
    if (!walk.run(question, body.root, reports)) return null;
    return move(walk).finish();
}
