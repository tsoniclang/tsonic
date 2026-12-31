import { Id } from "../../base/identity/id.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { IdList } from "../../base/identity/list.js";
import {
    ArrayBuild,
    ArrayFill,
    Begin,
    type Build,
    type Capture,
    ClosureBuild,
    Complete,
    InterfaceBuild,
    Join,
    Quoted,
    Widen,
} from "../operations/build.js";
import { type Body, bodyRows, type BodyRows } from "./body.js";
import { Call, ValueTarget } from "../operations/call.js";
import {
    Arithmetic,
    Bound,
    Compare,
    type Compute,
    Convert,
    Not,
    OpenCompute,
    Test,
    Unary,
} from "../operations/compute.js";
import type { ModuleConstantId } from "../storage/key.js";
import type { Constant, ConstantId } from "../storage/constant.js";
import {
    Background,
    Advance,
    Element,
    Produce,
    Await,
    Choose,
    type Control,
    Leave,
    type Loop,
    type Protect,
    type Scope,
    type Start,
    ThrowExit,
    Yield,
} from "../operations/control.js";
import type { Operation, OperationId, OperationRow } from "../operations/operation.js";
import { type Parts, partsOf, Unpack } from "../operations/parts.js";
import {
    ElementStep,
    type Operand,
    type Place,
    type PlaceId,
    selector,
    type Taken,
    TargetStep,
} from "../storage/place.js";
import type { Run, BodyPool } from "../storage/run.js";
import type { Slot, SlotId } from "../storage/slot.js";
import { Split } from "../operations/split.js";
import { Borrow, Copy, Move, Pin, type Transfer, Unpin, type Write } from "../operations/transfer.js";
import {
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type origins,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";

// A slot that an operation reads. `fixed` means an identity dependency, with no read of the referent.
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

// One evaluation order for the slot, constant and module dependencies of an operation.
export interface InputSink {
    input(this: mut<this>, value: SlotInput): void;
    constant(this: mut<this>, id: ConstantId, take: boolean): void;
    path(this: mut<this>, id: PlaceId): void;
    global(this: mut<this>, id: ModuleConstantId): void;
}

// The slots that one operation reads, in the order in which a target evaluates them.
// What the blocks inside the operation read is not included.
export class Inputs implements InputSink {
    private rows: List<SlotInput>;

    constructor() {
        this.rows = createList<SlotInput>();
    }

    count(): uint32 {
        return rowCount(this.rows);
    }
    at(position: uint32): SlotInput {
        return rowAt(this.rows, position);
    }

    input(this: mut<Inputs>, value: SlotInput): void {
        appendRow(this.rows, value);
    }
    constant(this: mut<Inputs>, _id: ConstantId, _take: boolean): void {}
    path(this: mut<Inputs>, _id: PlaceId): void {}
    global(this: mut<Inputs>, _id: ModuleConstantId): void {}

    read(this: mut<Inputs>, body: BodyRows, operation: Operation): void {
        while (this.count() !== 0) {
            popRow(this.rows);
        }
        this.append(body, operation);
    }

    append(this: mut<Inputs>, body: BodyRows, operation: Operation): void {
        visitInputs(this, body, operation);
    }
}

function slot<S extends InputSink>(out: mut<S>, slot: SlotId): void {
    out.input(new SlotInput(slot, false, false, null));
}

function consume<S extends InputSink>(out: mut<S>, slot: SlotId): void {
    out.input(new SlotInput(slot, false, true, null));
}

function taken<S extends InputSink>(out: mut<S>, value: Taken): void {
    if (is<Id<Slot>>(value)) {
        consume(out, value);
    } else {
        out.constant(value, true);
    }
}

function list<S extends InputSink>(out: mut<S>, body: BodyRows, values: Run<Taken, BodyPool>): void {
    for (let position: uint32 = 0; position < values.count; position += 1) {
        taken(out, body.taken.at(body.pool.at(values, position)));
    }
}

// The slots in a place. `addressed` is true if the operation needs to know where it is, but not what it holds.
function place<S extends InputSink>(
    out: mut<S>,
    body: BodyRows,
    id: PlaceId,
    addressed: boolean,
    identity: boolean,
): void {
    const place = body.places.at(id);
    const root = place.root;
    if (is<Id<Slot>>(root)) {
        out.input(new SlotInput(root, identity || (addressed && referent(body, place)), false, id));
    } else {
        out.global(root);
    }
    visitIndices(out, body, id);
    out.path(id);
}

// Address operands are evaluated once before reading or installing the value.
export function visitIndices<S extends InputSink>(out: mut<S>, body: BodyRows, id: PlaceId): void {
    const place = body.places.at(id);
    for (let position: uint32 = 0; position < place.steps.count; position += 1) {
        const step = body.steps.at(body.pool.at(place.steps, position));
        const part = selector(step);
        if (part !== null) {
            slot(out, part);
        } else if (is<ElementStep>(step)) {
            const index = step.index;
            if (is<Id<Constant>>(index)) {
                out.constant(index, false);
            }
        }
    }
}

function operand<S extends InputSink>(out: mut<S>, body: BodyRows, value: Operand): void {
    if (is<Id<Constant>>(value)) {
        out.constant(value, false);
        return;
    }
    place(out, body, value, false, false);
}

function call<S extends InputSink>(out: mut<S>, body: BodyRows, call: Call): void {
    const target = call.target;
    if (is<ValueTarget>(target)) {
        const callee = target.callee;
        if (target.mode.owned()) {
            taken(out, callee);
        } else if (is<Id<Slot>>(callee)) {
            slot(out, callee);
        } else {
            out.constant(callee, false);
        }
    }
    list(out, body, call.inputs);
}

function captures<S extends InputSink>(out: mut<S>, body: BodyRows, captures: Run<Capture, BodyPool>): void {
    for (let position: uint32 = 0; position < captures.count; position += 1) {
        consume(out, body.captures.at(body.pool.at(captures, position)).value);
    }
}

function write<S extends InputSink>(out: mut<S>, body: BodyRows, operation: Write): void {
    if (body.places.at(operation.place).steps.count !== 0) {
        place(out, body, operation.place, true, false);
    }
    taken(out, operation.value);
}

function transfer<S extends InputSink>(out: mut<S>, body: BodyRows, operation: Transfer): void {
    if (is<Copy>(operation)) {
        place(out, body, operation.place, false, false);
    } else if (is<Move>(operation)) {
        place(out, body, operation.place, false, false);
    } else if (is<Borrow>(operation)) {
        place(out, body, operation.place, true, false);
    } else if (is<Pin>(operation)) {
        place(out, body, operation.place, true, true);
    } else if (is<Unpin>(operation)) {
        taken(out, operation.pin);
    } else {
        write(out, body, operation);
    }
}

function compute<S extends InputSink>(out: mut<S>, body: BodyRows, operation: Compute): void {
    if (is<Arithmetic>(operation)) {
        operand(out, body, operation.left);
        operand(out, body, operation.right);
    } else if (is<Compare>(operation)) {
        operand(out, body, operation.left);
        operand(out, body, operation.right);
    } else if (is<OpenCompute>(operation)) {
        operand(out, body, operation.left);
        if (operation.right !== null) {
            operand(out, body, operation.right);
        }
    } else if (is<Bound>(operation)) {
        operand(out, body, operation.index);
        operand(out, body, operation.length);
    } else if (is<Unary>(operation)) {
        operand(out, body, operation.operand);
    } else if (is<Not>(operation)) {
        operand(out, body, operation.operand);
    } else if (is<Convert>(operation)) {
        operand(out, body, operation.operand);
    } else {
        tested(out, body, operation);
    }
}

function tested<S extends InputSink>(out: mut<S>, body: BodyRows, operation: Test): void {
    place(out, body, operation.place, false, false);
}

function build<S extends InputSink>(out: mut<S>, body: BodyRows, operation: Build): void {
    if (is<Complete>(operation)) {
        slot(out, operation.object);
    } else if (is<ArrayBuild>(operation)) {
        list(out, body, operation.elements);
    } else if (is<Join>(operation)) {
        list(out, body, operation.parts);
    } else if (is<ClosureBuild>(operation)) {
        captures(out, body, operation.captures);
    } else if (is<InterfaceBuild>(operation)) {
        consume(out, operation.value);
    } else if (is<Widen>(operation)) {
        taken(out, operation.value);
    } else {
        withoutInputs(operation);
    }
}

function control<S extends InputSink>(out: mut<S>, body: BodyRows, operation: Control): void {
    if (is<Await>(operation)) {
        taken(out, operation.task);
    } else if (is<Yield>(operation)) {
        taken(out, operation.value);
    } else if (is<Background>(operation)) {
        taken(out, operation.value);
    } else if (is<Advance>(operation)) {
        if (is<Produce>(operation.item)) {
            consume(out, operation.source);
        } else {
            slot(out, operation.source);
        }
    } else if (is<Choose>(operation)) {
        operand(out, body, operation.test);
    } else if (is<Leave>(operation)) {
        const exit = operation.exit;
        if (is<ThrowExit>(exit)) {
            taken(out, exit.error);
        }
    } else {
        withoutInputs(operation);
    }
}

export function visitInputs<S extends InputSink>(out: mut<S>, body: BodyRows, operation: Operation): void {
    if (is<Transfer>(operation)) {
        transfer(out, body, operation);
    } else if (is<Compute>(operation)) {
        compute(out, body, operation);
    } else if (is<Build>(operation)) {
        build(out, body, operation);
    } else if (is<Parts>(operation)) {
        consume(out, partsOf(operation));
        if (is<Split>(operation)) {
            operand(out, body, operation.at);
        }
    } else if (is<Call>(operation)) {
        call(out, body, operation);
    } else {
        control(out, body, operation);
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

    count(): uint32 {
        return this.size;
    }
    at(position: uint32): SlotInput {
        return this.rows.at(this.first + position);
    }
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
function withoutResult(
    _operation:
        Write | Unpin | Bound | Complete | Parts | Scope | Choose | Loop | Protect | Leave | Start | Background | Yield,
): null {
    return null;
}

function referent(body: BodyRows, place: Place): boolean {
    return place.steps.count !== 0 && is<TargetStep>(body.steps.at(body.pool.at(place.steps, 0)));
}

export function builtSlot(operation: Build): SlotId | null {
    if (is<Begin>(operation)) {
        return operation.result;
    }
    if (is<ArrayBuild>(operation)) {
        return operation.result;
    }
    if (is<ArrayFill>(operation)) {
        return operation.result;
    }
    if (is<ClosureBuild>(operation)) {
        return operation.result;
    }
    if (is<InterfaceBuild>(operation)) {
        return operation.result;
    }
    if (is<Join>(operation)) {
        return operation.result;
    }
    if (is<Quoted>(operation)) {
        return operation.result;
    }
    return is<Widen>(operation) ? operation.result : withoutResult(operation);
}

export function computedSlot(operation: Compute): SlotId | null {
    if (is<Arithmetic>(operation)) {
        return operation.result;
    }
    if (is<Unary>(operation)) {
        return operation.result;
    }
    if (is<Compare>(operation)) {
        return operation.result;
    }
    if (is<Not>(operation)) {
        return operation.result;
    }
    if (is<Convert>(operation)) {
        return operation.result;
    }
    if (is<OpenCompute>(operation)) {
        return operation.result;
    }
    return is<Test>(operation) ? operation.result : withoutResult(operation);
}

// The slot that an operation fills with its result. `Parts` fill several, see `partSlots`.
export function resultOf(operation: Operation): SlotId | null {
    if (is<Copy>(operation)) {
        return operation.result;
    }
    if (is<Move>(operation)) {
        return operation.result;
    }
    if (is<Borrow>(operation)) {
        return operation.result;
    }
    if (is<Pin>(operation)) {
        return operation.result;
    }
    if (is<Call>(operation)) {
        return operation.result;
    }
    if (is<Await>(operation)) {
        return operation.result;
    }
    if (is<Advance>(operation)) {
        const item = operation.item;
        if (is<Element>(item)) {
            return item.at;
        }
        return is<Produce>(item) ? item.value : item.value;
    }
    if (is<Compute>(operation)) {
        return computedSlot(operation);
    }
    return is<Build>(operation) ? builtSlot(operation) : withoutResult(operation);
}

// The slot that an operation takes and fills again when it completes.
export function returnedTo(operation: Operation): SlotId | null {
    return is<Advance>(operation) && is<Produce>(operation.item) ? operation.source : null;
}

// The slots that the operation fills. What is still in them is released from the last one to the first one.
export function partSlots(body: Body | BodyRows, operation: Parts): IdList<Slot> {
    const rows = bodyRows(body);
    let result = new IdList<Slot>();
    if (is<Unpack>(operation)) {
        for (let position: uint32 = 0; position < operation.parts.count; position += 1) {
            result.append(rows.pool.at(operation.parts, position));
        }
        return move(result);
    }
    if (is<Split>(operation)) {
        result.append(operation.first);
        result.append(operation.second);
        return move(result);
    }
    const count = operation.count;
    if (count !== null) {
        result.append(count);
    }
    for (let position: uint32 = 0; position < operation.named.count; position += 1) {
        result.append(rows.elements.at(rows.pool.at(operation.named, position)).slot);
    }
    const skipped = operation.others.skipped;
    if (skipped !== null) {
        result.append(skipped);
    }
    const tail = operation.others.tail;
    if (tail !== null) {
        result.append(tail);
    }
    return move(result);
}
