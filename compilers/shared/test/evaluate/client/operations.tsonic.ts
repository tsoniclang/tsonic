import { proofOperation } from "../../lowering/proof.tsonic.js";
import { mutablePassing, readPassing } from "../../../src/types/rows/type-rows.js";
import { Id } from "../../../src/base/identity/id.js";
import {
    storageAllocate,
    storageCapacity,
    storageEdit,
    storageEnd,
    storageFree,
    storagePut,
    storageRead,
    storageSlide,
    Storage,
    storageTake,
    storageTransfer,
    interiorAccess,
    interiorEnclose,
    interiorExclusive,
    interiorInspect,
    Interior,
    interiorOpen,
    Atomic,
    CompareExchange,
    Exchange,
    FetchAdd,
    Init,
    Load,
    Store,
    listClear,
    listLen,
    ListAction,
    listPush,
    listRemove,
    Resize,
    errorError,
    ErrorAction,
    MachineTarget,
    wordTarget,
    type MachineOp,
    ReplaceValue,
    slicePart,
    slicePartToChange,
    SliceAction,
} from "../../../src/core/operations/machine.js";
import {
    OrderChoice,
    acquire,
    acquireRelease,
    relaxed,
    release,
    sequential,
} from "../../../src/types/builtins/orders.js";
import { IdList } from "../../../src/base/identity/list.js";
import {
    ArrayBuild,
    ArrayFill,
    Begin,
    Capture,
    ClosureBuild,
    Complete,
    InterfaceBuild,
    Widen,
} from "../../../src/core/operations/build.js";
import { Call, SlotTarget, type Target, ValueTarget } from "../../../src/core/operations/call.js";
import {
    builtWordInit,
    builtCompareExchange,
    type BuiltIn,
    builtLoad,
    builtStore,
} from "../../../src/types/builtins/operations.js";
import { Arithmetic, below, Bound, Compare, Convert, Not, Test, Unary } from "../../../src/core/operations/compute.js";
import type { Constant } from "../../../src/core/storage/constant.js";
import {
    Await,
    BreakExit,
    Choose,
    ContinueExit,
    Leave,
    Loop,
    ReturnExit,
    Start,
    Yield,
} from "../../../src/core/operations/control.js";
import { Block } from "../../../src/core/storage/block.js";
import type { ClosureKey, DeliveryKey, ExternalKey, InstanceKey } from "../../../src/core/storage/key.js";
import { LoopMark } from "../../../src/core/storage/marks.js";
import { type Operation, OperationRow } from "../../../src/core/operations/operation.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import type { Operand, Taken } from "../../../src/core/storage/place.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../../../src/core/operations/transfer.js";
import { appendRow, popRow } from "../../../src/platform/list.js";
import {
    type NumericOperator,
    opAdd,
    opBitAnd,
    opBitOr,
    opBitXor,
    opComplement,
    opDivide,
    opMultiply,
    opNegate,
    opPositive,
    opPower,
    opRemainder,
    opShiftLeft,
    opShiftRight,
    opShiftRightUnsigned,
    opSubtract,
} from "../../../src/syntax/tokens/operators.js";
import { WrappingOperator } from "../../../src/names/declarations/core.js";
import { arithmeticFails, conversionFails } from "../../../src/types/builtins/faults.js";
import {
    compareIdentity,
    type CompareSubject,
    compareText,
    compareTruth,
    convertingTo,
    NumericOperation,
    type Relation,
    relationEqual,
    relationGreater,
    relationGreaterEqual,
    relationLess,
    relationLessEqual,
    relationNotEqual,
} from "../../../src/types/domains/operators.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { Error, type mut, type uint32 } from "../../../src/platform/core.js";
import { origin, passing, placeAt, slotAt, typeAt } from "./builder.tsonic.js";
import { domain } from "./types.tsonic.js";
import type { Draft } from "./bodies.tsonic.js";

// Operations. Each is added to the block that is written now.
export function add(draft: mut<Draft>, operation: Operation): void {
    const node = new Id<Node>(draft.first + draft.code.operations.count());
    draft.operations.append(proofOperation(draft.code, new OperationRow(new Origin(node, roleWritten), operation)));
}

export function moves(draft: mut<Draft>, result: uint32, source: uint32): void {
    add(draft, new Move(slotAt(result), placeAt(source)));
}
export function copies(draft: mut<Draft>, result: uint32, source: uint32): void {
    add(draft, new Copy(slotAt(result), placeAt(source)));
}
export function lends(draft: mut<Draft>, result: uint32, source: uint32, mode: uint32): void {
    const view = draft.code.places.at(placeAt(source)).type;
    add(draft, new Borrow(slotAt(result), placeAt(source), passing(mode), view));
}
export function pins(draft: mut<Draft>, result: uint32, source: uint32): void {
    add(draft, new Pin(slotAt(result), placeAt(source)));
}
export function unpins(draft: mut<Draft>, pin: uint32): void {
    add(draft, new Unpin(slotAt(pin)));
}
export function writes(draft: mut<Draft>, destination: uint32, value: uint32): void {
    add(draft, new Write(placeAt(destination), slotAt(value), null));
}
export function begins(draft: mut<Draft>, result: uint32, type: uint32): void {
    add(draft, new Begin(slotAt(result), typeAt(type)));
}
export function completes(draft: mut<Draft>, object: uint32): void {
    add(draft, new Complete(slotAt(object)));
}
// Blocks inside an operation, in the order in which it names them.
export function opens(draft: mut<Draft>): void {
    draft.starts.append(draft.operations.count());
}
export function ends(draft: mut<Draft>): void {
    const start = draft.starts.pop();
    let inside = new IdList<OperationRow>();
    for (let position = start; position < draft.operations.count(); position += 1) {
        inside.append(draft.operations.at(position));
    }
    draft.operations.truncate(start);
    const block = draft.code.block(inside);
    draft.firsts.append(block.first);
    draft.counts.append(block.count);
}
export function lastBlock(draft: mut<Draft>): Block {
    const first = draft.firsts.pop();
    return new Block(first, draft.counts.pop());
}

export function readsPlace(draft: mut<Draft>, position: uint32): void {
    appendRow<Operand>(draft.operands, placeAt(position));
}
export function readsConstant(draft: mut<Draft>, position: uint32): void {
    appendRow<Operand>(draft.operands, new Id<Constant>(position));
}

export function chooses(draft: mut<Draft>): void {
    const no = lastBlock(draft);
    const yes = lastBlock(draft);
    const test = popRow(draft.operands);
    add(draft, new Choose(test, yes, no));
}
export function loop(draft: mut<Draft>): uint32 {
    return draft.code.loops.add(new LoopMark()).position;
}
export function repeats(draft: mut<Draft>, mark: uint32): void {
    const step = lastBlock(draft);
    const body = lastBlock(draft);
    add(draft, new Loop(new Id<LoopMark>(mark), body, step));
}
export function suspends(draft: mut<Draft>, form: uint32): void {
    draft.form = form;
}
export function starts(draft: mut<Draft>): void {
    add(draft, new Start());
}
export function awaits(draft: mut<Draft>, result: uint32, task: uint32): void {
    add(draft, new Await(result === 0 ? null : slotAt(result - 1), slotAt(task)));
}
export function yields(draft: mut<Draft>, value: uint32): void {
    add(draft, new Yield(slotAt(value)));
}
export function returns(draft: mut<Draft>, result: uint32): void {
    const exit = new ReturnExit(result === 0 ? null : slotAt(result - 1));
    add(draft, new Leave(exit));
}
export function breaks(draft: mut<Draft>, mark: uint32): void {
    add(draft, new Leave(new BreakExit(new Id<LoopMark>(mark))));
}
export function continues(draft: mut<Draft>, mark: uint32): void {
    add(draft, new Leave(new ContinueExit(new Id<LoopMark>(mark))));
}

function operator(name: string): NumericOperator {
    if (name === "Add") {
        return opAdd;
    }
    if (name === "Subtract") {
        return opSubtract;
    }
    if (name === "Multiply") {
        return opMultiply;
    }
    if (name === "Divide") {
        return opDivide;
    }
    if (name === "Remainder") {
        return opRemainder;
    }
    if (name === "BitAnd") {
        return opBitAnd;
    }
    if (name === "BitOr") {
        return opBitOr;
    }
    if (name === "BitXor") {
        return opBitXor;
    }
    if (name === "ShiftLeft") {
        return opShiftLeft;
    }
    if (name === "ShiftRight") {
        return opShiftRight;
    }
    if (name === "ShiftRightUnsigned") {
        return opShiftRightUnsigned;
    }
    if (name === "Power") {
        return opPower;
    }
    if (name === "Negate") {
        return opNegate;
    }
    if (name === "Positive") {
        return opPositive;
    }
    if (name === "Complement") {
        return opComplement;
    }
    throw new Error("Unknown operator");
}
function relation(name: string): Relation {
    if (name === "equal") {
        return relationEqual;
    }
    if (name === "not equal") {
        return relationNotEqual;
    }
    if (name === "less") {
        return relationLess;
    }
    if (name === "less or equal") {
        return relationLessEqual;
    }
    if (name === "greater") {
        return relationGreater;
    }
    if (name === "greater or equal") {
        return relationGreaterEqual;
    }
    throw new Error("Unknown relation");
}
function subject(name: string): CompareSubject {
    if (name === "truth") {
        return compareTruth;
    }
    if (name === "text") {
        return compareText;
    }
    return name === "identity" ? compareIdentity : domain(name);
}
function arithmetic(name: string, type: string, wrapping: boolean): NumericOperation {
    const known = operator(name);
    return wrapping
        ? NumericOperation.wrapping(new WrappingOperator(name, known), domain(type))
        : NumericOperation.select(known, domain(type));
}
export function computes(draft: mut<Draft>, result: uint32, name: string, type: string, wrapping: boolean): void {
    const right = popRow(draft.operands);
    const left = popRow(draft.operands);
    const operation = arithmetic(name, type, wrapping);
    add(draft, new Arithmetic(slotAt(result), operation, left, right, arithmeticFails(operation, null)));
}
export function computesOne(draft: mut<Draft>, result: uint32, name: string, type: string, wrapping: boolean): void {
    const operand = popRow(draft.operands);
    const operation = arithmetic(name, type, wrapping);
    add(draft, new Unary(slotAt(result), operation, operand));
}
export function converts(draft: mut<Draft>, result: uint32, from: string, to: string): void {
    const operand = popRow(draft.operands);
    const conversion = convertingTo(domain(from), domain(to));
    add(draft, new Convert(slotAt(result), conversion, operand, conversionFails(conversion, null)));
}
export function bounds(draft: mut<Draft>): void {
    const length = popRow(draft.operands);
    const index = popRow(draft.operands);
    add(draft, new Bound(index, length, below, true, false));
}
export function compares(draft: mut<Draft>, result: uint32, name: string, type: string): void {
    const right = popRow(draft.operands);
    const left = popRow(draft.operands);
    add(draft, new Compare(slotAt(result), relation(name), subject(type), left, right));
}
export function negates(draft: mut<Draft>, result: uint32): void {
    const operand = popRow(draft.operands);
    add(draft, new Not(slotAt(result), operand));
}
export function testedArm(draft: mut<Draft>, arm: uint32): void {
    draft.arms.append(typeAt(arm));
}
export function testsArms(draft: mut<Draft>, result: uint32, source: uint32): void {
    const run = draft.code.pool.run(draft.arms);
    draft.arms.clear();
    add(draft, new Test(slotAt(result), placeAt(source), run, null, typeAt(0)));
}

export function take(draft: mut<Draft>, value: uint32): void {
    draft.taken.append(draft.code.taken.add(slotAt(value)));
}
export function takeConstant(draft: mut<Draft>, value: uint32): void {
    draft.taken.append(draft.code.taken.add(new Id<Constant>(value)));
}

function calls(draft: mut<Draft>, result: uint32, target: Target): void {
    const inputs = draft.code.pool.run(draft.taken);
    draft.taken.clear();
    add(draft, new Call(result === 0 ? null : slotAt(result - 1), target, inputs));
}

// `result` is one more than the position of a slot, or zero.
export function callsInstance(draft: mut<Draft>, result: uint32, target: uint32): void {
    calls(draft, result, new Id<InstanceKey>(target));
}
export function callsValue(draft: mut<Draft>, result: uint32, callee: uint32, exclusive: boolean): void {
    calls(draft, result, new ValueTarget(slotAt(callee), null, exclusive ? mutablePassing : readPassing));
}
export function callsExternal(draft: mut<Draft>, result: uint32, target: uint32): void {
    calls(draft, result, new Id<ExternalKey>(target));
}
export function callsConstant(draft: mut<Draft>, result: uint32, callee: uint32): void {
    calls(draft, result, new ValueTarget(new Id<Constant>(callee), null, readPassing));
}
function builtIn(name: string): BuiltIn {
    if (name === "init") {
        return builtWordInit;
    }
    if (name === "load") {
        return builtLoad;
    }
    if (name === "compare exchange") {
        return builtCompareExchange;
    }
    if (name === "store") {
        return builtStore;
    }
    throw new Error("Unknown operation");
}
export function callsBuiltIn(draft: mut<Draft>, result: uint32, name: string, type: uint32): void {
    if (name === "error") {
        calls(draft, result, new MachineTarget(new ErrorAction(errorError), typeAt(type)));
        return;
    }
    const orders = name === "init" ? null : new OrderChoice(relaxed, name === "compare exchange" ? relaxed : null);
    calls(draft, result, wordTarget(builtIn(name), typeAt(type), orders));
}
export function buildsArray(draft: mut<Draft>, result: uint32, type: uint32): void {
    const elements = draft.code.pool.run(draft.taken);
    draft.taken.clear();
    add(draft, new ArrayBuild(slotAt(result), typeAt(type), elements));
}
export function fillsArray(draft: mut<Draft>, result: uint32, type: uint32): void {
    add(draft, new ArrayFill(slotAt(result), typeAt(type)));
}
export function widens(draft: mut<Draft>, result: uint32, from: uint32, to: uint32): void {
    const last = draft.taken.pop();
    const value: Taken = draft.code.taken.at(last);
    add(draft, new Widen(slotAt(result), typeAt(from), typeAt(to), value));
}
export function writesConstant(draft: mut<Draft>, destination: uint32, value: uint32): void {
    add(draft, new Write(placeAt(destination), new Id<Constant>(value), null));
}
export function callsMember(draft: mut<Draft>, result: uint32, member: uint32): void {
    calls(draft, result, new SlotTarget(member));
}

export function capture(draft: mut<Draft>, value: uint32, source: uint32): void {
    draft.captured.append(draft.code.captures.add(new Capture(slotAt(value), placeAt(source), origin())));
}

export function closes(draft: mut<Draft>, result: uint32, body: uint32): void {
    const captures = draft.code.pool.run(draft.captured);
    draft.captured.clear();
    add(draft, new ClosureBuild(slotAt(result), new Id<ClosureKey>(body), captures, false));
}

export function shows(draft: mut<Draft>, result: uint32, delivery: uint32, value: uint32, mode: uint32): void {
    add(draft, new InterfaceBuild(slotAt(result), new Id<DeliveryKey>(delivery), slotAt(value), passing(mode)));
}

function instruction(name: string, clone: uint32): MachineOp {
    if (name === "allocate") {
        return new Storage(storageAllocate);
    }
    if (name === "capacity") {
        return new Storage(storageCapacity);
    }
    if (name === "put") {
        return new Storage(storagePut);
    }
    if (name === "read") {
        return new Storage(storageRead);
    }
    if (name === "edit") {
        return new Storage(storageEdit);
    }
    if (name === "take") {
        return new Storage(storageTake);
    }
    if (name === "end") {
        return new Storage(storageEnd);
    }
    if (name === "slide") {
        return new Storage(storageSlide);
    }
    if (name === "transfer") {
        return new Storage(storageTransfer);
    }
    if (name === "free") {
        return new Storage(storageFree);
    }
    if (name === "enclose") {
        return new Interior(interiorEnclose);
    }
    if (name === "open") {
        return new Interior(interiorOpen);
    }
    if (name === "access") {
        return new Interior(interiorAccess);
    }
    if (name === "inspect") {
        return new Interior(interiorInspect);
    }
    if (name === "exclusive") {
        return new Interior(interiorExclusive);
    }
    if (name === "init") {
        return new Atomic(new Init());
    }
    if (name === "load") {
        return new Atomic(new Load(acquire));
    }
    if (name === "store") {
        return new Atomic(new Store(release));
    }
    if (name === "exchange") {
        return new Atomic(new Exchange(relaxed));
    }
    if (name === "cas") {
        return new Atomic(new CompareExchange(acquireRelease, acquire));
    }
    if (name === "add") {
        return new Atomic(new FetchAdd(sequential));
    }
    if (name === "len") {
        return new ListAction(listLen);
    }
    if (name === "clear") {
        return new ListAction(listClear);
    }
    if (name === "push") {
        return new ListAction(listPush);
    }
    if (name === "remove") {
        return new ListAction(listRemove);
    }
    if (name === "resize") {
        return new ListAction(new Resize(clone === 0 ? null : new Id<InstanceKey>(clone - 1)));
    }
    if (name === "part") {
        return new SliceAction(slicePart);
    }
    if (name === "partMut") {
        return new SliceAction(slicePartToChange);
    }
    if (name === "replace") {
        return new ReplaceValue(null);
    }
    throw new Error("Unknown machine operation");
}

export function machineCall(draft: mut<Draft>, result: uint32, name: string, type: uint32, clone: uint32): void {
    calls(draft, result, new MachineTarget(instruction(name, clone), typeAt(type)));
}
