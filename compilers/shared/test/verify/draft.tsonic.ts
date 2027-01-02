import { proofOperation, ProofScope } from "../lowering/proof.tsonic.js";
import { Id } from "../../src/base/identity/id.js";
import { Arena } from "../../src/base/identity/arena.js";
import { IdList } from "../../src/base/identity/list.js";
import type { Block } from "../../src/core/storage/block.js";
import { type Body, Result } from "../../src/core/bodies/body.js";
import { LocalDeclaration, Builder } from "../../src/core/bodies/builder.js";
import { ArrayBuild, Begin, Capture, ClosureBuild, Complete } from "../../src/core/operations/build.js";
import { Call, type Target, ValueTarget } from "../../src/core/operations/call.js";
import { Arithmetic, Test } from "../../src/core/operations/compute.js";
import type { Constant, ConstantId } from "../../src/core/storage/constant.js";
import {
    Advance,
    Await,
    BreakExit,
    Choose,
    ContinueExit,
    Finalizer,
    Handler,
    Leave,
    Loop,
    Produce,
    Protect,
    ReturnExit,
    Scope,
    Start,
    ThrowExit,
    Yield,
} from "../../src/core/operations/control.js";
import { ClosureKey, ExternalKey, InstanceKey } from "../../src/core/storage/key.js";
import type { LoopMark, ScopeMark } from "../../src/core/storage/marks.js";
import { type Operation, OperationRow } from "../../src/core/operations/operation.js";
import { Origin, roleReceiver } from "../../src/core/storage/origin.js";
import { NamedElement, OtherElements, Unpack, UnpackList } from "../../src/core/operations/parts.js";
import { Split } from "../../src/core/operations/split.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    MemberField,
    type Operand,
    Place,
    type PlaceId,
    SharedStep,
    type Step,
    type Taken,
    TargetStep,
} from "../../src/core/storage/place.js";
import { Run, type BodyPool } from "../../src/core/storage/run.js";
import { Slot, type SlotId, SlotName } from "../../src/core/storage/slot.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../../src/core/operations/transfer.js";
import { domainInt32 } from "../../src/names/declarations/standard.js";
import { type borrow, move, type mut, type owned, type uint32 } from "../../src/platform/core.js";
import { rowAt } from "../../src/platform/list.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import { opAdd, opDivide } from "../../src/syntax/tokens/operators.js";
import { NumericOperation } from "../../src/types/domains/operators.js";
import { ownedPassing, readPassing, type TypeId, type TypeRow } from "../../src/types/rows/type-rows.js";
import { modeOf, type Shape, names, slotAt, type Types, typeAt, at } from "./model.tsonic.js";

// A body that a test writes, operation by operation.
export class Draft {
    builder: Builder;
    readonly proof: ProofScope;
    blocks: Arena<Block>;
    current: IdList<OperationRow>;
    taken: IdList<Taken>;
    captures: IdList<Capture>;
    result: Result | null;
    // The place that the next operation uses.
    root: SlotId;
    steps: IdList<Step>;
    members: IdList<MemberField>;
    parts: IdList<Slot>;
    named: IdList<NamedElement>;
    type: TypeId;

    constructor(types: mut<Types>) {
        let builder = new Builder(types.stamps.next());
        this.proof = new ProofScope(builder, at(0));
        this.builder = move(builder);
        this.blocks = new Arena<Block>();
        this.current = new IdList<OperationRow>();
        this.taken = new IdList<Taken>();
        this.captures = new IdList<Capture>();
        this.result = null;
        this.root = slotAt(0);
        this.steps = new IdList<Step>();
        this.members = new IdList<MemberField>();
        this.parts = new IdList<Slot>();
        this.named = new IdList<NamedElement>();
        this.type = typeAt(0);
    }

    name(): SlotName {
        const count = this.builder.rows.slots.count();
        return new SlotName("x", at(names + count));
    }

    add(this: mut<Draft>, operation: Operation): void {
        const node = this.builder.rows.operations.count();
        proofOperation(this.builder.rows, new OperationRow(at(node), operation));
    }

    receiver(this: mut<Draft>, operation: Operation): void {
        const node = new Id<Node>(this.builder.rows.operations.count());
        proofOperation(this.builder.rows, new OperationRow(new Origin(node, roleReceiver), operation));
    }
}

export function createDraft(types: mut<Types>): Draft {
    return new Draft(types);
}

export function input(draft: mut<Draft>, type: uint32, content: string): void {
    const name = draft.name();
    draft.builder.input(typeAt(type), modeOf(content), name);
}

export function result(draft: mut<Draft>, type: uint32, content: string): void {
    draft.builder.result(typeAt(type), modeOf(content));
    draft.result = new Result(typeAt(type), modeOf(content));
}

export function local(draft: mut<Draft>, type: uint32, scope: uint32, content: string): void {
    const name = draft.name();
    draft.builder.local(
        typeAt(type),
        modeOf(content),
        new LocalDeclaration(name, new Id<ScopeMark>(scope), true, draft.proof.root),
    );
}

export function temporary(draft: mut<Draft>, type: uint32, scope: uint32): void {
    draft.builder.temporary(typeAt(type), new Id<ScopeMark>(scope));
}

// What a loop keeps from round to round.
export function kept(draft: mut<Draft>, type: uint32, scope: uint32, content: string): void {
    draft.builder.kept(typeAt(type), modeOf(content), new Id<ScopeMark>(scope));
}

export function loan(draft: mut<Draft>, type: uint32, scope: uint32, content: string): void {
    draft.builder.loan(typeAt(type), modeOf(content), new Id<ScopeMark>(scope), null);
}

// The slot of a handler has a name, and the one of a finalizer has none.
export function error(draft: mut<Draft>, type: uint32, scope: uint32, named: boolean): void {
    let name: SlotName | null = null;
    if (named) {
        name = draft.name();
    }
    draft.builder.local(
        typeAt(type),
        ownedPassing,
        new LocalDeclaration(name, new Id<ScopeMark>(scope), true, draft.proof.root),
    );
}

export function scope(draft: mut<Draft>): uint32 {
    const parent = draft.builder.root;
    return draft.builder.scope(parent).position;
}
export function loop(draft: mut<Draft>): uint32 {
    return draft.builder.loop().position;
}

function place(draft: mut<Draft>, slot: uint32): Operand {
    return draft.builder.place(slotAt(slot));
}

// The slot of the place, and then its fields.
export function start(draft: mut<Draft>, slot: uint32): void {
    draft.root = slotAt(slot);
    draft.type = draft.builder.rows.slots.at(slotAt(slot)).type;
}

export function step(draft: mut<Draft>, types: Types, position: uint32): void {
    const shape: borrow<Shape> = rowAt(types.shapes, draft.type.position);
    const type = rowAt(shape.fields, position).type;
    draft.steps.append(draft.builder.rows.steps.add(new FieldStep(position, type)));
    draft.type = type;
}

// Constant `index` or the index in a slot.
export function stepElement(draft: mut<Draft>, types: Types, index: uint32, known: boolean): void {
    const shape: borrow<Shape> = rowAt(types.shapes, draft.type.position);
    const type = rowAt(shape.fields, 0).type;
    const at: SlotId | ConstantId = known ? new Id<Constant>(index) : slotAt(index);
    draft.steps.append(draft.builder.rows.steps.add(new ElementStep(at, type, null)));
    draft.type = type;
}

export function stepTarget(draft: mut<Draft>): void {
    draft.steps.append(draft.builder.rows.steps.add(new TargetStep(draft.type)));
}

// The payload of an arm. The place is a union.
export function stepArm(draft: mut<Draft>, type: uint32): void {
    draft.steps.append(draft.builder.rows.steps.add(new ArmStep(typeAt(type))));
    draft.type = typeAt(type);
}

// A field that several members have. The members come first, with one more than the position, or zero.
export function member(draft: mut<Draft>, type: uint32, position: uint32): void {
    draft.members.append(
        draft.builder.rows.members.add(new MemberField(typeAt(type), position === 0 ? null : position - 1)),
    );
}

export function stepShared(draft: mut<Draft>, name: string, type: uint32): void {
    const members = draft.builder.rows.pool.run(draft.members);
    draft.members.clear();
    draft.steps.append(draft.builder.rows.steps.add(new SharedStep(name, typeAt(type), members)));
    draft.type = typeAt(type);
}

function current(draft: mut<Draft>): PlaceId {
    const steps = draft.builder.rows.pool.run(draft.steps);
    draft.steps.clear();
    return draft.builder.rows.places.add(new Place(draft.root, steps, draft.type));
}

export function copy(draft: mut<Draft>, result: uint32): void {
    const from = current(draft);
    draft.add(new Copy(slotAt(result), from));
}

export function take(draft: mut<Draft>, result: uint32): void {
    const from = current(draft);
    draft.add(new Move(slotAt(result), from));
}

export function lend(draft: mut<Draft>, result: uint32, content: string): void {
    const from = current(draft);
    const view = draft.builder.rows.places.at(from).type;
    draft.add(new Borrow(slotAt(result), from, modeOf(content), view));
}

export function pin(draft: mut<Draft>, result: uint32): void {
    const from = current(draft);
    draft.add(new Pin(slotAt(result), from));
}
export function unpin(draft: mut<Draft>, slot: uint32): void {
    draft.add(new Unpin(slotAt(slot)));
}

// The receiver of a method, for reading or for change.
export function receives(draft: mut<Draft>, result: uint32, content: string): void {
    const from = current(draft);
    const view = draft.builder.rows.places.at(from).type;
    draft.receiver(new Borrow(slotAt(result), from, modeOf(content), view));
}

export function write(draft: mut<Draft>, value: uint32): void {
    const to = current(draft);
    draft.add(new Write(to, slotAt(value), null));
}

export function setConstant(draft: mut<Draft>, constant: uint32): void {
    const to = current(draft);
    draft.add(new Write(to, new Id<Constant>(constant), null));
}

export function begin(draft: mut<Draft>, object: uint32): void {
    const type = draft.builder.rows.slots.at(slotAt(object)).type;
    draft.add(new Begin(slotAt(object), type));
}

export function complete(draft: mut<Draft>, object: uint32): void {
    draft.add(new Complete(slotAt(object)));
}

export function arithmetic(draft: mut<Draft>, result: uint32, left: uint32, right: uint32, divide: boolean): void {
    const first = place(draft, left);
    const second = place(draft, right);
    const operation = NumericOperation.select(divide ? opDivide : opAdd, domainInt32);
    draft.add(new Arithmetic(slotAt(result), operation, first, second, divide));
}

export function tests(draft: mut<Draft>, result: uint32): void {
    const from = current(draft);
    const view = draft.builder.rows.places.at(from).type;
    draft.add(new Test(slotAt(result), from, new Run<TypeRow, BodyPool>(0, 0), null, view));
}

export function pass(draft: mut<Draft>, slot: uint32): void {
    const row = draft.builder.rows.taken.add(slotAt(slot));
    draft.taken.append(row);
}

export function buildArray(draft: mut<Draft>, result: uint32): void {
    const inputs = draft.builder.rows.pool.run(draft.taken);
    draft.taken.clear();
    const type = draft.builder.rows.slots.at(slotAt(result)).type;
    draft.add(new ArrayBuild(slotAt(result), type, inputs));
}

export function part(draft: mut<Draft>, slot: uint32): void {
    draft.parts.append(slotAt(slot));
}
export function unpack(draft: mut<Draft>, value: uint32): void {
    const parts = draft.builder.rows.pool.run(draft.parts);
    draft.parts.clear();
    draft.add(new Unpack(slotAt(value), parts));
}

export function named(draft: mut<Draft>, position: uint32, slot: uint32): void {
    draft.named.append(draft.builder.rows.elements.add(new NamedElement(position, slotAt(slot))));
}
export function otherElements(skipped: uint32 | null, tail: uint32 | null): OtherElements {
    return new OtherElements(skipped === null ? null : slotAt(skipped), tail === null ? null : slotAt(tail));
}
export function unpackList(
    draft: mut<Draft>,
    value: uint32,
    count: uint32 | null,
    width: uint32,
    others: OtherElements,
): void {
    const parts = draft.builder.rows.pool.run(draft.named);
    draft.named.clear();
    draft.add(new UnpackList(slotAt(value), count === null ? null : slotAt(count), width, parts, others));
}
export function split(draft: mut<Draft>, source: uint32, at: uint32, fails: boolean): void {
    const position = place(draft, at);
    const halves = new Split(draft.parts.at(0), draft.parts.at(1), slotAt(source), position, fails);
    draft.parts.clear();
    draft.add(halves);
}

function call(draft: mut<Draft>, result: SlotId | null, target: Target): void {
    const inputs = draft.builder.rows.pool.run(draft.taken);
    draft.taken.clear();
    draft.add(new Call(result, target, inputs));
}

export function callInstance(draft: mut<Draft>, result: uint32 | null, instance: uint32): void {
    call(draft, result === null ? null : slotAt(result), new Id<InstanceKey>(instance));
}

// An external operation, a lock on what a slot refers to, or new shared storage.
export function callExternal(draft: mut<Draft>, result: uint32 | null, external: uint32): void {
    call(draft, result === null ? null : slotAt(result), new Id<ExternalKey>(external));
}

export function starts(draft: mut<Draft>): void {
    draft.add(new Start());
}
export function yields(draft: mut<Draft>, value: uint32): void {
    draft.add(new Yield(slotAt(value)));
}
export function awaits(draft: mut<Draft>, result: uint32 | null, task: uint32): void {
    draft.add(new Await(result === null ? null : slotAt(result), slotAt(task)));
}

// `known` is the number of a closure that the value is known to be.
export function callValue(draft: mut<Draft>, result: uint32 | null, callee: uint32, known: uint32 | null): void {
    const body = known === null ? null : new Id<ClosureKey>(known);
    call(draft, result === null ? null : slotAt(result), new ValueTarget(slotAt(callee), body, readPassing));
}

export function capture(draft: mut<Draft>, type: uint32, content: string): void {
    const name = draft.name();
    draft.builder.capture(typeAt(type), modeOf(content), name);
}

// The next capture gets the value of the slot. It came from the current place.
export function keep(draft: mut<Draft>, slot: uint32): void {
    const source = current(draft);
    draft.captures.append(draft.builder.rows.captures.add(new Capture(slotAt(slot), source, at(slot))));
}

export function buildClosure(draft: mut<Draft>, result: uint32, closure: uint32): void {
    const captures = draft.builder.rows.pool.run(draft.captures);
    draft.captures.clear();
    draft.add(new ClosureBuild(slotAt(result), new Id<ClosureKey>(closure), captures, false));
}

function blockAt(draft: Draft, position: uint32): Block {
    return draft.blocks.at(new Id<Block>(position));
}

export function operations(draft: Draft): uint32 {
    return draft.builder.rows.operations.count();
}
export function append(draft: mut<Draft>, operation: uint32): void {
    draft.current.append(new Id<OperationRow>(operation));
}

export function block(draft: mut<Draft>): uint32 {
    const row = draft.builder.rows.block(draft.current);
    draft.current.clear();
    return draft.blocks.add(row).position;
}

export function inScope(draft: mut<Draft>, mark: uint32, body: uint32): void {
    const inside = blockAt(draft, body);
    draft.add(new Scope(new Id<ScopeMark>(mark), inside));
}

export function choose(draft: mut<Draft>, test: uint32, yes: uint32, no: uint32): void {
    const first = blockAt(draft, yes);
    const second = blockAt(draft, no);
    const value = place(draft, test);
    draft.add(new Choose(value, first, second));
}

export function chooseConstant(draft: mut<Draft>, test: uint32, yes: uint32, no: uint32): void {
    const first = blockAt(draft, yes);
    const second = blockAt(draft, no);
    draft.add(new Choose(new Id<Constant>(test), first, second));
}

export function repeat(draft: mut<Draft>, mark: uint32, body: uint32, step: uint32): void {
    const first = blockAt(draft, body);
    const second = blockAt(draft, step);
    draft.add(new Loop(new Id<LoopMark>(mark), first, second));
}

export function advance(draft: mut<Draft>, item: uint32, sequence: uint32, end: uint32, waits: boolean): void {
    const last = blockAt(draft, end);
    draft.add(new Advance(slotAt(sequence), new Produce(slotAt(item), waits), last));
}

export function handler(draft: Draft, error: uint32, body: uint32): Handler {
    return new Handler(slotAt(error), blockAt(draft, body));
}

export function finalizer(draft: Draft, pending: uint32, body: uint32): Finalizer {
    return new Finalizer(slotAt(pending), blockAt(draft, body));
}

export function protect(draft: mut<Draft>, body: uint32, first: Handler | null, second: Finalizer | null): void {
    const inside = blockAt(draft, body);
    draft.add(new Protect(inside, first, second));
}

export function leaveReturn(draft: mut<Draft>, value: uint32 | null): void {
    const exit = new ReturnExit(value === null ? null : slotAt(value));
    draft.add(new Leave(exit));
}
export function leaveBreak(draft: mut<Draft>, mark: uint32): void {
    draft.add(new Leave(new BreakExit(new Id<LoopMark>(mark))));
}
export function leaveContinue(draft: mut<Draft>, mark: uint32): void {
    draft.add(new Leave(new ContinueExit(new Id<LoopMark>(mark))));
}
export function leaveThrow(draft: mut<Draft>, error: uint32): void {
    draft.add(new Leave(new ThrowExit(slotAt(error))));
}

export function finish(draft: owned<Draft>, root: uint32): Body {
    const row = blockAt(draft, root);
    draft.proof.close(draft.builder);
    const spare = new Builder(draft.builder.rows.owner);
    const builder = move(draft.builder);
    draft.builder = move(spare);
    return move(builder).finish(row, draft.result);
}
