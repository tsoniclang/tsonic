import { rowAt, rowCount } from "../../../src/platform/list.js";
import type { Action } from "../../../src/core/bodies/release.js";
import { orderedActionUses, orderedUses } from "../../../src/core/bodies/uses.js";
import { Callee, None, type Verified, useEnd, usePut, useRead, useTake } from "../../../src/core/bodies/verified.js";
import { Fillers, wholeSlot } from "../../../src/core/bodies/fillers.js";
import { written } from "../../../src/program/rows/order.js";
import { Outline } from "../../../src/program/rows/outline.js";
import { ticketProgram } from "./ticket.tsonic.js";
import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { Body, BodyRows, Result } from "../../../src/core/bodies/body.js";
import { Inputs, partSlots, resultOf } from "../../../src/core/bodies/inputs.js";
import { ArrayBuild, ArrayFill, Begin, Capture, ClosureBuild, Complete, InterfaceBuild, Join, Widen } from "../../../src/core/operations/build.js";
import { BuiltInTarget, Call, ValueTarget } from "../../../src/core/operations/call.js";
import { Arithmetic, below, Bound, Compare, Convert, Find, Not, Test, Unary } from "../../../src/core/operations/compute.js";
import { Advance, Await, Background, BreakExit, Choose, Element, Finalizer, Leave, Loop, Protect, ReturnExit, Scope, Start, Yield } from "../../../src/core/operations/control.js";
import { type Operation, OperationRow } from "../../../src/core/operations/operation.js";
import { NamedElement, OtherElements, Unpack, UnpackList } from "../../../src/core/operations/parts.js";
import { Split } from "../../../src/core/operations/split.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../../../src/core/operations/transfer.js";
import { Block } from "../../../src/core/storage/block.js";
import type { Constant } from "../../../src/core/storage/constant.js";
import type { ClosureKey, InstanceKey, DeliveryKey, ModuleConstantKey } from "../../../src/core/storage/key.js";
import type { LoopMark, ScopeMark } from "../../../src/core/storage/marks.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import { ElementStep, Place, type Step, type Taken } from "../../../src/core/storage/place.js";
import { Run } from "../../../src/core/storage/run.js";
import { resultSlot, Slot, temporarySlot } from "../../../src/core/storage/slot.js";
import { domainInt32, domainInt64 } from "../../../src/names/declarations/standard.js";
import { type borrow, is, move, type mut, type uint32 } from "../../../src/platform/core.js";
import { Operands } from "../../../src/program/rows/operands.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { opAdd, opNegate } from "../../../src/syntax/tokens/operators.js";
import { type BuiltIn,
    builtShared, builtAtomic, builtMutex, builtError, builtErrorText, builtWeaken, builtUpgrade, builtLoad,
    builtStore, builtCompareExchange, builtLock, builtCount, builtAdd, builtInsert, builtAppend, builtAppendOwned, builtPop,
    builtRemove, builtExchange, builtClear, builtReserve, builtResize, builtPart, builtPartToChange, builtMap,
    builtSet, builtGet, builtPut, builtReplace, builtTake, builtInclude, builtExclude, builtFound, builtJoin,
    builtIsEmpty, builtByteCount, builtCharacterCount, builtCompare, builtContains, builtStartsWith,
    builtEndsWith, builtSplit, builtReplaceAll, builtTrim, builtUpper, builtLower, builtToBytes, builtStart,
    builtEnd, builtFind, builtFindLast, builtSlice, builtOffset8, builtOffset16, builtAt8, builtAt16, builtAfter, builtNext,
    builtPrevious, builtCode, builtParse, builtFromCode, builtFromBytes, builtRegExp, builtTest, builtMatch,
    builtMatches, builtSwap, builtSwapAll, builtRewrite, builtRewriteAll, builtDivide, builtMatchText,
    builtMatchStart, builtMatchEnd, builtGroup, builtGroupStart, builtGroupEnd, builtNamed, builtNamedStart,
    builtNamedEnd, builtUnknown, builtAsText, builtAsTruth, builtAsNumber, builtIsAbsent, builtReplaceValue
} from "../../../src/types/builtins/operations.js";
import { convertingTo, modeWrapping, NumericOperation, relationLess } from "../../../src/types/domains/operators.js";
import { mutablePassing, ownedPassing, type PassingMode, readPassing, type TypeRow } from "../../../src/types/rows/type-rows.js";

// Each operation is independent. Its local slot and place numbers name the same four test operands.
const left = new Id<Slot>(0);
const right = new Id<Slot>(1);
const result = new Id<Slot>(2);
const second = new Id<Slot>(3);
const a = new Id<Place>(0);
const b = new Id<Place>(1);
const type = new Id<TypeRow>(0);
const other = new Id<TypeRow>(1);

function operands(): BodyRows {
    let rows = new BodyRows();
    rows.places.add(new Place(left, new Run<Step>(0, 0), type));
    rows.places.add(new Place(right, new Run<Step>(0, 0), type));
    return move(rows);
}

function matches(rows: BodyRows, form: Operation, count: uint32, gives: boolean): boolean {
    let inputs = new Inputs();
    inputs.read(rows, form);
    if (inputs.count() !== count) return false;
    if (count > 0 && !inputs.at(0).slot.same(left)) return false;
    if (count > 1 && !inputs.at(1).slot.same(right)) return false;
    const output = resultOf(form);
    return output === null ? !gives : gives && output.same(result);
}

function transfers(rows: BodyRows): boolean {
    return matches(rows, new Move(result, a), 1, true)
        && matches(rows, new Copy(result, a), 1, true)
        && matches(rows, new Borrow(result, a, readPassing, type), 1, true)
        && matches(rows, new Write(b, left, null), 1, false)
        && matches(rows, new Pin(result, a), 1, true)
        && matches(rows, new Unpin(left), 1, false);
}

function computations(rows: mut<BodyRows>): boolean {
    const add = new NumericOperation(opAdd, domainInt32, modeWrapping);
    const negate = new NumericOperation(opNegate, domainInt32, modeWrapping);
    const convert = convertingTo(domainInt32, domainInt64, false);
    const arms = rows.pool.single(type);
    return matches(rows, new Arithmetic(result, add, a, b, false), 2, true)
        && matches(rows, new Unary(result, negate, a, false), 1, true)
        && matches(rows, new Compare(result, relationLess, domainInt32, a, b), 2, true)
        && matches(rows, new Not(result, a), 1, true)
        && matches(rows, new Convert(result, convert, a, false), 1, true)
        && matches(rows, new Bound(a, b, below, true, false), 2, false)
        && matches(rows, new Test(result, a, arms, null, other), 1, true)
        && matches(rows, new Find(result, a, b, false, true), 2, true)
        && matches(rows, new Find(result, a, b, true, false), 2, true);
}

function builds(rows: mut<BodyRows>): boolean {
    const value = rows.taken.add(left);
    const values = rows.pool.single(value);
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const capture = rows.captures.add(new Capture(left, b, origin));
    const captures = rows.pool.single(capture);
    const closure = new ClosureBuild(result, new Id<ClosureKey>(0), captures, false);
    const delivery = new InterfaceBuild(result, new Id<DeliveryKey>(0), left, ownedPassing);
    return matches(rows, new Begin(result, type), 0, true)
        && matches(rows, new Complete(left), 1, false)
        && matches(rows, new ArrayBuild(result, type, values), 1, true)
        && matches(rows, new ArrayFill(result, type), 0, true)
        && matches(rows, closure, 1, true) && matches(rows, delivery, 1, true)
        && matches(rows, new Widen(result, type, other, left), 1, true)
        && matches(rows, new Join(result, values), 1, true);
}

function parts(rows: mut<BodyRows>): boolean {
    const split = new Split(result, second, left, b, true);
    const pair = partSlots(rows, split);
    if (pair.count() !== 2 || !pair.at(0).same(result) || !pair.at(1).same(second)) return false;
    const fields = rows.pool.single(result);
    const item = rows.elements.add(new NamedElement(1, result));
    const named = rows.pool.single(item);
    const list = new UnpackList(left, right, 2, named, new OtherElements(second, null));
    const outputs = partSlots(rows, list);
    if (outputs.count() !== 3 || !outputs.at(0).same(right) || !outputs.at(1).same(result) || !outputs.at(2).same(second)) return false;
    return matches(rows, new Unpack(left, fields), 1, false) && matches(rows, list, 1, false)
        && matches(rows, split, 2, false);
}

function control(rows: mut<BodyRows>): boolean {
    const body = new Block(0, 0);
    const loop = new Id<LoopMark>(0);
    const input = rows.taken.add(right);
    const args = rows.pool.single(input);
    const chosen = new ValueTarget(left, null, true);
    const call = new Call(result, chosen, args);
    return chosen.exclusive && matches(rows, call, 2, true)
        && matches(rows, new Scope(new Id<ScopeMark>(1), body), 0, false)
        && matches(rows, new Choose(a, body, body), 1, false)
        && matches(rows, new Loop(loop, body, body), 0, false)
        && matches(rows, new Protect(body, null, new Finalizer(second, body)), 0, false)
        && matches(rows, new Leave(new BreakExit(loop)), 0, false)
        && matches(rows, new Start(), 0, false)
        && matches(rows, new Background(left), 1, false)
        && matches(rows, new Await(result, left), 1, true)
        && matches(rows, new Yield(left), 1, false)
        && matches(rows, new Advance(left, new Element(result), body), 1, true);
}

export function operationForms(): boolean {
    let rows = operands();
    return transfers(rows) && computations(rows) && builds(rows) && parts(rows) && control(rows);
}

// Pin and a projected store depend on the path even when the referent is incomplete.
export function pathInputs(): boolean {
    let rows = operands();
    const at = new Id<Constant>(3);
    let path = new IdList<Step>();
    path.append(rows.steps.add(new ElementStep(right, type, null)));
    path.append(rows.steps.add(new ElementStep(at, type, null)));
    const steps = rows.pool.run(path);
    const nested = rows.places.add(new Place(left, steps, type));
    const global = rows.places.add(new Place(new Id<ModuleConstantKey>(2), steps, type));
    const hold = new Pin(result, nested);
    if (!matches(rows, hold, 2, true)) return false;
    let inputs = new Inputs();
    inputs.read(rows, new Write(nested, second, null));
    if (inputs.count() !== 3 || !inputs.at(0).slot.same(left) || !inputs.at(1).slot.same(right)) return false;
    if (!inputs.at(2).taken || !inputs.at(2).slot.same(second)) return false;
    let values = new Operands();
    values.read(rows, new Pin(result, global));
    if (values.globals.count() !== 1 || values.globals.at(0).position !== 2) return false;
    return values.values.count() === 1 && values.values.at(0).same(at);
}

function builtin(operation: BuiltIn, x: PassingMode | null, y: PassingMode | null, z: PassingMode | null): boolean {
    const target = new BuiltInTarget(operation, type, null, null);
    let rows = new BodyRows();
    let ids = new IdList<Taken>();
    if (x !== null) ids.append(rows.taken.add(left));
    if (y !== null) ids.append(rows.taken.add(right));
    if (z !== null) ids.append(rows.taken.add(second));
    const args = rows.pool.run(ids);
    const call = new Call(null, target, args);
    let inputs = new Inputs();
    inputs.read(rows, call);
    if (inputs.count() !== args.count || !is<BuiltInTarget>(call.target)) return false;
    const modes = target.operation.inputs;
    return (x === null || modes.at(0).same(x)) && (y === null || modes.at(1).same(y)) && (z === null || modes.at(2).same(z));
}

// The input modes are from the written call table, including every optional arity.
function group1(): boolean {
    return builtin(builtShared, ownedPassing, null, null)
        && builtin(builtAtomic, ownedPassing, null, null)
        && builtin(builtMutex, ownedPassing, null, null)
        && builtin(builtError, ownedPassing, null, null)
        && builtin(builtErrorText, readPassing, null, null)
        && builtin(builtWeaken, readPassing, null, null)
        && builtin(builtUpgrade, readPassing, null, null)
        && builtin(builtLoad, readPassing, null, null)
        && builtin(builtStore, readPassing, ownedPassing, null)
        && builtin(builtCompareExchange, readPassing, ownedPassing, ownedPassing)
        && builtin(builtLock, readPassing, null, null)
        && builtin(builtCount, readPassing, null, null)
        && builtin(builtAdd, mutablePassing, ownedPassing, null)
        && builtin(builtInsert, mutablePassing, ownedPassing, ownedPassing)
        && builtin(builtAppend, mutablePassing, ownedPassing, readPassing)
        && builtin(builtAppendOwned, mutablePassing, ownedPassing, ownedPassing)
        && builtin(builtPop, mutablePassing, null, null)
        && builtin(builtRemove, mutablePassing, ownedPassing, null)
        && builtin(builtExchange, mutablePassing, ownedPassing, ownedPassing)
        && builtin(builtClear, mutablePassing, null, null)
        && builtin(builtReserve, mutablePassing, ownedPassing, null)
        && builtin(builtResize, mutablePassing, ownedPassing, readPassing)
        && builtin(builtPart, readPassing, null, null);
}

function group2(): boolean {
    return builtin(builtPart, readPassing, ownedPassing, null)
        && builtin(builtPart, readPassing, ownedPassing, ownedPassing)
        && builtin(builtPartToChange, mutablePassing, null, null)
        && builtin(builtPartToChange, mutablePassing, ownedPassing, null)
        && builtin(builtPartToChange, mutablePassing, ownedPassing, ownedPassing)
        && builtin(builtMap, null, null, null)
        && builtin(builtSet, null, null, null)
        && builtin(builtGet, readPassing, readPassing, null)
        && builtin(builtPut, mutablePassing, ownedPassing, ownedPassing)
        && builtin(builtReplace, mutablePassing, ownedPassing, ownedPassing)
        && builtin(builtTake, mutablePassing, readPassing, null)
        && builtin(builtInclude, mutablePassing, ownedPassing, null)
        && builtin(builtExclude, mutablePassing, readPassing, null)
        && builtin(builtFound, ownedPassing, null, null)
        && builtin(builtJoin, readPassing, readPassing, null)
        && builtin(builtIsEmpty, readPassing, null, null)
        && builtin(builtByteCount, readPassing, null, null)
        && builtin(builtCharacterCount, readPassing, null, null)
        && builtin(builtCompare, readPassing, readPassing, null)
        && builtin(builtContains, readPassing, readPassing, null)
        && builtin(builtStartsWith, readPassing, readPassing, null)
        && builtin(builtEndsWith, readPassing, readPassing, null);
}

function group3(): boolean {
    return builtin(builtSplit, readPassing, readPassing, null)
        && builtin(builtReplaceAll, readPassing, readPassing, readPassing)
        && builtin(builtTrim, readPassing, null, null)
        && builtin(builtUpper, readPassing, null, null)
        && builtin(builtLower, readPassing, null, null)
        && builtin(builtToBytes, readPassing, null, null)
        && builtin(builtStart, readPassing, null, null)
        && builtin(builtEnd, readPassing, null, null)
        && builtin(builtFind, readPassing, readPassing, null)
        && builtin(builtFind, readPassing, readPassing, readPassing)
        && builtin(builtFindLast, readPassing, readPassing, null)
        && builtin(builtSlice, readPassing, readPassing, null)
        && builtin(builtSlice, readPassing, readPassing, readPassing)
        && builtin(builtOffset8, readPassing, readPassing, null)
        && builtin(builtAt8, readPassing, ownedPassing, null)
        && builtin(builtOffset16, readPassing, readPassing, null)
        && builtin(builtAt16, readPassing, ownedPassing, null)
        && builtin(builtAfter, readPassing, readPassing, null)
        && builtin(builtNext, readPassing, null, null)
        && builtin(builtPrevious, readPassing, null, null)
        && builtin(builtCode, readPassing, null, null)
        && builtin(builtParse, readPassing, null, null)
        && builtin(builtFromCode, ownedPassing, null, null)
        && builtin(builtFromBytes, readPassing, null, null);
}

function group4(): boolean {
    return builtin(builtRegExp, readPassing, null, null)
        && builtin(builtRegExp, readPassing, readPassing, null)
        && builtin(builtTest, readPassing, readPassing, null)
        && builtin(builtMatch, readPassing, readPassing, null)
        && builtin(builtMatch, readPassing, readPassing, readPassing)
        && builtin(builtMatches, readPassing, readPassing, null)
        && builtin(builtSwap, readPassing, readPassing, readPassing)
        && builtin(builtSwapAll, readPassing, readPassing, readPassing)
        && builtin(builtRewrite, readPassing, readPassing, readPassing)
        && builtin(builtRewriteAll, readPassing, readPassing, readPassing)
        && builtin(builtDivide, readPassing, readPassing, null)
        && builtin(builtMatchText, readPassing, null, null)
        && builtin(builtMatchStart, readPassing, null, null)
        && builtin(builtMatchEnd, readPassing, null, null)
        && builtin(builtGroup, readPassing, ownedPassing, null)
        && builtin(builtGroupStart, readPassing, ownedPassing, null)
        && builtin(builtGroupEnd, readPassing, ownedPassing, null)
        && builtin(builtNamed, readPassing, readPassing, null)
        && builtin(builtNamedStart, readPassing, readPassing, null)
        && builtin(builtNamedEnd, readPassing, readPassing, null)
        && builtin(builtUnknown, ownedPassing, null, null)
        && builtin(builtAsText, readPassing, null, null);
}

function group5(): boolean {
    return builtin(builtAsTruth, readPassing, null, null)
        && builtin(builtAsNumber, readPassing, null, null)
        && builtin(builtIsAbsent, readPassing, null, null)
        && builtin(builtReplaceValue, mutablePassing, ownedPassing, null);
}

export function builtInForms(): boolean {
    return group1() && group2() && group3() && group4() && group5();
}

export function bodyReaders(): boolean {
    const program = ticketProgram();
    const body: borrow<Body> = program.instance(new Id<InstanceKey>(0)).code.body;
    const blocks = new Outline(body);
    const order = written(body, body.root);
    const makers = new Fillers(body);
    if (order.count() !== 14 || !makers.original(new Id<Slot>(0))) return false;
    let operands = new Operands();
    for (let i: uint32 = 0; i < order.count(); i += 1) {
        const id = order.at(i);
        if (id.position !== i || !blocks.operation(body, blocks.spot(id)).same(id)) return false;
        operands.read(body, body.row(id).operation);
        if (operands.values.count() !== 0 || operands.globals.count() !== 0) return false;
    }
    const ticket = wholeSlot(body, new Id<Place>(0));
    const maker = makers.source(new Id<Slot>(4));
    return ticket !== null && ticket.position === 0 && maker !== null && maker.position === 10;
}

export function exactUses(): boolean {
    const program = ticketProgram();
    const code: borrow<Verified> = program.instance(new Id<InstanceKey>(0)).code;
    for (let i: uint32 = 0; i < code.body.operationCount(); i += 1) {
        const id = new Id<OperationRow>(i);
        const uses = orderedUses(code.body, id);
        const expected = code.uses(id);
        if (rowCount(uses) !== expected.count) return false;
        for (let j: uint32 = 0; j < expected.count; j += 1) {
            const actual = rowAt(uses, j);
            const known = code.use(code.at(expected, j));
            if (!actual.action.same(known.action) || !actual.access.same(known.access)) return false;
        }
    }
    if (code.actionCount() !== 2 || code.blockCount() !== 12 || code.useCount() !== 6) return false;
    if (code.startCount() !== code.facts.starts.count() || code.frameRowCount() !== 1) return false;
    const end = orderedActionUses(code.body, code.facts, new Id<Action>(0));
    return rowCount(end) === 1 && rowAt(end, 0).action.same(useEnd);
}

export function indexedUses(): boolean {
    let rows = operands();
    const at = new Id<Constant>(3);
    const mark = new Id<ScopeMark>(0);
    for (let i: uint32 = 0; i < 4; i += 1) rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, mark));
    let path = new IdList<Step>();
    path.append(rows.steps.add(new ElementStep(right, type, null)));
    path.append(rows.steps.add(new ElementStep(at, type, null)));
    const steps = rows.pool.run(path);
    const nested = rows.places.add(new Place(left, steps, type));
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const write = rows.operations.add(new OperationRow(origin, new Write(nested, second, null)));
    const arg = rows.taken.add(second);
    const args = rows.pool.single(arg);
    const call = rows.operations.add(new OperationRow(origin, new Call(result, new ValueTarget(left, null, false), args)));
    const empty = new Run<Slot>(0, 0);
    const body = new Body(move(rows), empty, empty, null, new Block(0, 0));
    const store = orderedUses(body, write);
    if (rowCount(store) !== 4 || !rowAt(store, 0).action.same(useRead) || !rowAt(store, 1).action.same(useRead)) return false;
    const key = rowAt(store, 0).subject;
    const index = rowAt(store, 1).subject;
    if (!is<Id<Slot>>(key) || !key.same(right) || !is<Id<Constant>>(index) || !index.same(at)) return false;
    const put = rowAt(store, 3).subject;
    if (!rowAt(store, 2).action.same(useTake) || !rowAt(store, 3).action.same(usePut)) return false;
    if (!is<Id<Place>>(put) || !put.same(nested)) return false;
    const invoke = orderedUses(body, call);
    return rowCount(invoke) === 3 && rowAt(invoke, 0).action.same(useRead) && rowAt(invoke, 1).action.same(useTake)
        && is<Callee>(rowAt(invoke, 1).recipient) && rowAt(invoke, 2).action.same(usePut);
}

export function returnUses(): boolean {
    let rows = new BodyRows();
    const mark = new Id<ScopeMark>(0);
    const slot = rows.slots.add(new Slot(resultSlot, type, ownedPassing, null, mark));
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const value = rows.operations.add(new OperationRow(origin, new Leave(new ReturnExit(slot))));
    const nothing = rows.operations.add(new OperationRow(origin, new Leave(new ReturnExit(null))));
    const empty = new Run<Slot>(0, 0);
    const body = new Body(move(rows), empty, empty, new Result(type, ownedPassing), new Block(0, 0));
    const returned = orderedUses(body, value);
    if (rowCount(returned) !== 1 || rowCount(orderedUses(body, nothing)) !== 0) return false;
    const use = rowAt(returned, 0);
    const subject = use.subject;
    return is<Id<Slot>>(subject) && subject.same(slot) && use.action.same(useTake)
        && is<None>(use.recipient) && use.access.owned();
}
