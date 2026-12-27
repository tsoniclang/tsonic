import { Id } from "../../base/identity/id.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { IdList } from "../../base/identity/list.js";
import { ArrayBuild, ArrayFill, Begin, type Build, type Capture, ClosureBuild, Complete, InterfaceBuild, Join, Quoted, Widen } from "../operations/build.js";
import type { BodyRows } from "./body.js";
import { Call, ValueTarget } from "../operations/call.js";
import { Arithmetic, Bound, Compare, type Compute, Convert, Not, OpenCompute, Test, Unary, Find } from "../operations/compute.js";
import type { Constant } from "../storage/constant.js";
import { Background, Advance, Element, Entry, Produce, Await, Choose, type Control, Leave, type Loop, type Protect, type Scope, type Start, ThrowExit, Yield } from "../operations/control.js";
import type { Operation, OperationId, OperationRow } from "../operations/operation.js";
import { type Parts, partsOf, Unpack } from "../operations/parts.js";
import { type Operand, type Place, type PlaceId, selector, type Taken, TargetStep } from "../storage/place.js";
import type { Run } from "../storage/run.js";
import type { Slot, SlotId } from "../storage/slot.js";
import { Split } from "../operations/split.js";
import { Borrow, Copy, Move, Pin, type Transfer, Unpin, type Write } from "../operations/transfer.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type origins, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";

// A slot that an operation reads. `fixed` is true if only the loan in the slot matters and not what it refers to.
// `taken` is true if the operation takes the value over, so the slot is empty afterwards.
export class SlotInput implements ImplicitlyCopyable {
    readonly slot: SlotId;
    readonly fixed: boolean;
    readonly taken: boolean;
    // Present on the root slot, absent on the independent index operands.
    readonly place: PlaceId | null;

    constructor(slot: SlotId, fixed: boolean, taken: boolean, place: PlaceId | null) {
        this.place = place;
        this.slot = slot;
        this.fixed = fixed;
        this.taken = taken;
    }
}

// The slots that one operation reads, in the order in which a target evaluates them.
// What the blocks inside the operation read is not included.
export class Inputs {
    private rows: List<SlotInput>;

    constructor() { this.rows = createList<SlotInput>(); }

    count(): uint32 { return rowCount(this.rows); }
    at(position: uint32): SlotInput { return rowAt(this.rows, position); }

    private slot(this: mut<Inputs>, slot: SlotId): void { appendRow(this.rows, new SlotInput(slot, false, false, null)); }

    private consume(this: mut<Inputs>, slot: SlotId): void { appendRow(this.rows, new SlotInput(slot, false, true, null)); }

    private taken(this: mut<Inputs>, value: Taken): void {
        if (is<Id<Slot>>(value)) this.consume(value);
    }

    private list(this: mut<Inputs>, body: BodyRows, values: Run<Taken>): void {
        for (let position: uint32 = 0; position < values.count; position += 1) {
            this.taken(body.taken.at(body.pool.at(values, position)));
        }
    }

    // The slots in a place. `addressed` is true if the operation needs to know where it is, but not what it holds.
    private place(this: mut<Inputs>, body: BodyRows, id: PlaceId, addressed: boolean): void {
        const place = body.places.at(id);
        const root = place.root;
        if (is<Id<Slot>>(root)) appendRow(this.rows, new SlotInput(root, addressed && referent(body, place), false, id));
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const step = body.steps.at(body.pool.at(place.steps, position));
            const part = selector(step);
            if (part !== null) this.slot(part);
        }
    }

    private operand(this: mut<Inputs>, body: BodyRows, value: Operand): void {
        if (is<Id<Constant>>(value)) return;
        this.place(body, value, false);
    }

    private call(this: mut<Inputs>, body: BodyRows, call: Call): void {
        const target = call.target;
        if (is<ValueTarget>(target)) this.taken(target.callee);
        this.list(body, call.inputs);
    }

    private captures(this: mut<Inputs>, body: BodyRows, captures: Run<Capture>): void {
        for (let position: uint32 = 0; position < captures.count; position += 1) {
            this.consume(body.captures.at(body.pool.at(captures, position)).value);
        }
    }

    private write(this: mut<Inputs>, body: BodyRows, operation: Write): void {
        if (body.places.at(operation.place).steps.count !== 0) this.place(body, operation.place, true);
        this.taken(operation.value);
    }

    private transfer(this: mut<Inputs>, body: BodyRows, operation: Transfer): void {
        if (is<Copy>(operation)) this.place(body, operation.place, false);
        else if (is<Move>(operation)) this.place(body, operation.place, false);
        else if (is<Borrow>(operation)) this.place(body, operation.place, true);
        else if (is<Pin>(operation)) return;
        else if (is<Unpin>(operation)) this.taken(operation.pin);
        else this.write(body, operation);
    }

    private compute(this: mut<Inputs>, body: BodyRows, operation: Compute): void {
        if (is<Arithmetic>(operation)) {
            this.operand(body, operation.left);
            this.operand(body, operation.right);
        } else if (is<Compare>(operation)) {
            this.operand(body, operation.left);
            this.operand(body, operation.right);
        } else if (is<OpenCompute>(operation)) {
            this.operand(body, operation.left);
            if (operation.right !== null) this.operand(body, operation.right);
        } else if (is<Bound>(operation)) {
            this.operand(body, operation.index);
            this.operand(body, operation.length);
        } else if (is<Unary>(operation)) this.operand(body, operation.operand);
        else if (is<Not>(operation)) this.operand(body, operation.operand);
        else if (is<Convert>(operation)) this.operand(body, operation.operand);
        else if (is<Find>(operation)) {
            this.place(body, operation.map, false);
            this.operand(body, operation.key);
        }
        else this.tested(body, operation);
    }

    private tested(this: mut<Inputs>, body: BodyRows, operation: Test): void { this.place(body, operation.place, false); }

    private build(this: mut<Inputs>, body: BodyRows, operation: Build): void {
        if (is<Complete>(operation)) this.slot(operation.object);
        else if (is<ArrayBuild>(operation)) this.list(body, operation.elements);
        else if (is<Join>(operation)) this.list(body, operation.parts);
        else if (is<ClosureBuild>(operation)) this.captures(body, operation.captures);
        else if (is<InterfaceBuild>(operation)) this.consume(operation.value);
        else if (is<Widen>(operation)) this.taken(operation.value);
        else withoutInputs(operation);
    }

    private control(this: mut<Inputs>, body: BodyRows, operation: Control): void {
        if (is<Await>(operation)) this.taken(operation.task);
        else if (is<Yield>(operation)) this.taken(operation.value);
        else if (is<Background>(operation)) this.taken(operation.value);
        else if (is<Advance>(operation)) {
            if (is<Produce>(operation.item)) this.consume(operation.source);
            else this.slot(operation.source);
        } else if (is<Choose>(operation)) this.operand(body, operation.test);
        else if (is<Leave>(operation)) {
            const exit = operation.exit;
            if (is<ThrowExit>(exit)) this.taken(exit.error);
        } else withoutInputs(operation);
    }

    read(this: mut<Inputs>, body: BodyRows, operation: Operation): void {
        while (this.count() !== 0) popRow(this.rows);
        this.append(body, operation);
    }

    append(this: mut<Inputs>, body: BodyRows, operation: Operation): void {
        if (is<Transfer>(operation)) this.transfer(body, operation);
        else if (is<Compute>(operation)) this.compute(body, operation);
        else if (is<Build>(operation)) this.build(body, operation);
        else if (is<Parts>(operation)) {
            this.consume(partsOf(operation));
            if (is<Split>(operation)) this.operand(body, operation.at);
        }
        else if (is<Call>(operation)) this.call(body, operation);
        else this.control(body, operation);
    }
}

// A read-only run of inputs in evaluation order. Repeated slots are distinct inputs.
export class InputRun {
    private readonly rows: borrow<Inputs, rows>;
    private readonly first: uint32;
    private readonly size: uint32;

    constructor(rows: Inputs, first: uint32, end: uint32) {
        this.rows = rows;
        this.first = first;
        this.size = end - first;
    }

    count(): uint32 { return this.size; }
    at(position: uint32): SlotInput { return this.rows.at(this.first + position); }
}

// One reading of the operations for all the rules of a walk.
export class OperationInputs {
    private rows: Inputs;
    private ends: Uint32Vector;

    constructor(body: BodyRows) {
        this.rows = new Inputs();
        this.ends = new Uint32Vector(body.operations.count());
        for (let position: uint32 = 0; position < body.operations.count(); position += 1) {
            this.rows.append(body, body.operations.at(new Id<OperationRow>(position)).operation);
            this.ends.append(this.rows.count());
        }
    }

    of(operation: OperationId): origins<InputRun, this> {
        const first: uint32 = operation.position === 0 ? 0 : this.ends.at(operation.position - 1);
        return new InputRun(this.rows, first, this.ends.at(operation.position));
    }
}

// The last branch of each chain here names what is left, so that a new operation does not compile before it has its place.
function withoutInputs(_operation: Begin | ArrayFill | Quoted | Scope | Loop | Protect | Start): void {}
function withoutResult(_operation: Write | Unpin | Bound | Complete | Parts | Scope | Choose | Loop | Protect | Leave | Start | Background | Yield): null {
    return null;
}

function referent(body: BodyRows, place: Place): boolean {
    return place.steps.count !== 0 && is<TargetStep>(body.steps.at(body.pool.at(place.steps, 0)));
}

function builtSlot(operation: Build): SlotId | null {
    if (is<Begin>(operation)) return operation.result;
    if (is<ArrayBuild>(operation)) return operation.result;
    if (is<ArrayFill>(operation)) return operation.result;
    if (is<ClosureBuild>(operation)) return operation.result;
    if (is<InterfaceBuild>(operation)) return operation.result;
    if (is<Join>(operation)) return operation.result;
    if (is<Quoted>(operation)) return operation.result;
    return is<Widen>(operation) ? operation.result : withoutResult(operation);
}

function computedSlot(operation: Compute): SlotId | null {
    if (is<Arithmetic>(operation)) return operation.result;
    if (is<Unary>(operation)) return operation.result;
    if (is<Compare>(operation)) return operation.result;
    if (is<Not>(operation)) return operation.result;
    if (is<Convert>(operation)) return operation.result;
    if (is<OpenCompute>(operation)) return operation.result;
    if (is<Find>(operation)) return operation.result;
    return is<Test>(operation) ? operation.result : withoutResult(operation);
}

// The slot that an operation fills with its result. `Parts` fill several, see `partSlots`.
export function resultOf(operation: Operation): SlotId | null {
    if (is<Copy>(operation)) return operation.result;
    if (is<Move>(operation)) return operation.result;
    if (is<Borrow>(operation)) return operation.result;
    if (is<Pin>(operation)) return operation.result;
    if (is<Call>(operation)) return operation.result;
    if (is<Await>(operation)) return operation.result;
    if (is<Advance>(operation)) {
        const item = operation.item;
        if (is<Element>(item)) return item.at;
        if (is<Entry>(item)) return item.at;
        return is<Produce>(item) ? item.value : item.value;
    }
    if (is<Compute>(operation)) return computedSlot(operation);
    return is<Build>(operation) ? builtSlot(operation) : withoutResult(operation);
}

// The slot that an operation takes and fills again when it completes.
export function returnedTo(operation: Operation): SlotId | null {
    return is<Advance>(operation) && is<Produce>(operation.item) ? operation.source : null;
}

// The slots that the operation fills. What is still in them is released from the last one to the first one.
export function partSlots(rows: BodyRows, operation: Parts): IdList<Slot> {
    let result = new IdList<Slot>();
    if (is<Unpack>(operation)) {
        for (let position: uint32 = 0; position < operation.parts.count; position += 1) result.append(rows.pool.at(operation.parts, position));
        return move(result);
    }
    if (is<Split>(operation)) {
        result.append(operation.first);
        result.append(operation.second);
        return move(result);
    }
    const count = operation.count;
    if (count !== null) result.append(count);
    for (let position: uint32 = 0; position < operation.named.count; position += 1) {
        result.append(rows.elements.at(rows.pool.at(operation.named, position)).slot);
    }
    const skipped = operation.others.skipped;
    if (skipped !== null) result.append(skipped);
    const tail = operation.others.tail;
    if (tail !== null) result.append(tail);
    return move(result);
}
