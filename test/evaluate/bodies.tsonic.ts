import { Arena } from "../../src/base/arena.js";
import { Id } from "../../src/base/id.js";
import { IdList } from "../../src/base/id-list.js";
import { Body, BodyRows } from "../../src/core/body.js";
import { ArrayBuild, ArrayFill, Begin, Capture, ClosureBuild, Complete, InterfaceBuild, Widen } from "../../src/core/build.js";
import { type BuiltIn, builtAtomic, builtError, builtLoad, builtLock, builtMutex, builtShared, builtStore, BuiltInTarget, builtUpgrade, builtWeaken,
    Call, SlotTarget, type Target, ValueTarget } from "../../src/core/call.js";
import { Arithmetic, Bound, Compare, Convert, Not, Test, Unary } from "../../src/core/compute.js";
import { AbsentConstant, AggregateConstant, CallableConstant, ChangedElement, type Constant, FilledConstant, ScalarConstant, TextConstant } from "../../src/core/constant.js";
import { Await, BreakExit, Choose, ContinueExit, Finalizer, Handler, Leave, Loop, Protect, returnExit, Scope, Start, ThrowExit, Yield } from "../../src/core/control.js";
import { Edge, type EdgeWay, wayClosed, wayCompleted, wayFailed, wayLeft, wayNo, wayReleased, wayYes } from "../../src/core/edge.js";
import { Block } from "../../src/core/block.js";
import type { ClosureKey, DeliveryKey, ExternalKey, InstanceKey, ModuleConstantKey } from "../../src/core/key.js";
import { LoopMark, ScopeMark } from "../../src/core/marks.js";
import { type Operation, OperationRow } from "../../src/core/operation.js";
import { Origin, roleWritten } from "../../src/core/origin.js";
import { ArmStep, ElementStep, FieldStep, type Operand, Place, type Step, type Taken, TargetStep } from "../../src/core/place.js";
import { CaptureSlot, InputSlot, localSlot, resultSlot, Slot, type SlotRole, SlotUse, temporarySlot } from "../../src/core/slot.js";
import { Borrow, Copy, Move, Write } from "../../src/core/transfer.js";
import { always, ByArm, ByFlag, type Continuation, Either, Flag, FlagChange, type LivePlace, Release, type ReleaseStep, ScopeExit } from "../../src/core/release.js";
import type { Run } from "../../src/core/run.js";
import { Facts, OperationFacts, Verified } from "../../src/core/verified.js";
import type { Declaration } from "../../src/names/declaration.js";
import { domainFloat32, domainFloat64, domainInt16, domainInt32, domainInt64, domainInt8, domainUInt16, domainUInt32,
    domainUInt64, domainUInt8, type NumericDomain } from "../../src/names/standard.js";
import { Uint32Vector } from "../../src/base/uint32-vector.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../src/platform/list.js";
import { type NumericOperator, opAdd, opBitAnd, opBitOr, opBitXor, opComplement, opDivide, opMultiply, opNegate, opPositive,
    opRemainder, opShiftLeft, opShiftRight, opSubtract } from "../../src/syntax/operators.js";
import { compareIdentity, compareIndex, type CompareSubject, compareText, compareTruth, modeChecked, modeWrapping, NumericConversion, NumericOperation,
    policy, type Relation, relationEqual, relationGreater, relationGreaterEqual, relationLess, relationLessEqual,
    relationNotEqual } from "../../src/types/operators.js";
import { Delivery } from "../../src/core/delivery.js";
import { Module, ModuleConstant } from "../../src/program/boundary.js";
import { type BodyForm, Closure, Instance, ordinaryForm, sequenceForm, taskForm } from "../../src/core/function.js";
import { ArmPart, ClassLayout, Cleanup, type CleanupPart, ElementsPart, Field, FieldPart, PayloadPart } from "../../src/core/layout.js";
import { ProgramRows } from "../../src/program/program.js";
import { CallSignature, Definition, Input } from "../../src/core/signature.js";
import type { ModuleKey } from "../../src/source/project.js";
import type { Node } from "../../src/syntax/node.js";
import { kindAbsence, kindAtomic, kindBoolean, kindError, kindFixedArray, kindFin, kindGuard, kindInterface,
    kindMutex, kindNominal, kindShared, kindString, kindSequence, kindTask, kindVoid, kindWeak, Kind } from "../../src/types/domains.js";
import { Types } from "../../src/types/formation.js";
import { leafOrigin, mutableMode, Provider, readMode, ResultBinding, type ResultBindingId } from "../../src/types/origins.js";
import { mutablePassing, ownedPassing, ParameterList, type PassingMode, readPassing, type TypeId, type TypeRow } from "../../src/types/type-rows.js";
import { checked } from "./checked.tsonic.js";
import { NumericBits } from "../../src/platform/bits.js";
import { arithmeticFails, conversionFails, unaryFails } from "../../src/types/faults.js";
import { Scalar } from "../../src/types/value.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../src/platform/core.js";

// Writes a program from plain numbers. A list is gathered first and taken by the next row that needs it.
// A mode is 0 for a loan to read, 1 for a loan to change and 2 for a value.
export class Builder {
    types: Types;
    rows: ProgramRows;
    typeList: IdList<TypeRow>;
    parameters: ParameterList;
    fields: IdList<Field>;
    parts: IdList<CleanupPart>;
    components: IdList<Constant>;
    changes: IdList<ChangedElement>;
    functions: IdList<InstanceKey>;
    declarations: uint32;
    // The module of what is added now.
    module: uint32;
    // Whether the next class has `@reference`.
    reference: boolean;

    constructor() {
        this.types = new Types();
        this.rows = new ProgramRows();
        this.typeList = new IdList<TypeRow>();
        this.parameters = new ParameterList();
        this.fields = new IdList<Field>();
        this.parts = new IdList<CleanupPart>();
        this.components = new IdList<Constant>();
        this.changes = new IdList<ChangedElement>();
        this.functions = new IdList<InstanceKey>();
        this.declarations = 0;
        this.module = 0;
        this.reference = false;
    }
}

function passing(mode: uint32): PassingMode {
    if (mode === 0) return readPassing;
    return mode === 1 ? mutablePassing : ownedPassing;
}

function typeAt(position: uint32): TypeId { return new Id<TypeRow>(position); }
function slotAt(position: uint32): Id<Slot> { return new Id<Slot>(position); }
function placeAt(position: uint32): Id<Place> { return new Id<Place>(position); }
function origin(): Origin { return new Origin(new Id<Node>(0), roleWritten); }
function definition(builder: Builder, name: string): Definition { return new Definition(origin(), new Id<ModuleKey>(builder.module), name); }

// A program with one module.
// Whether the classes that follow have `@reference`.
export function byReference(builder: mut<Builder>, reference: boolean): void { builder.reference = reference; }
export function createBuilder(): Builder {
    let builder = new Builder();
    builder.rows.modules.append(new Module("app", "main", "src/main.ts"));
    return move(builder);
}

// Types.
function plain(builder: mut<Builder>, kind: Kind): uint32 { return builder.types.primitive(kind).position; }
export function domain(name: string): NumericDomain {
    if (name === "int8") return domainInt8;
    if (name === "int16") return domainInt16;
    if (name === "int32") return domainInt32;
    if (name === "int64") return domainInt64;
    if (name === "uint8") return domainUInt8;
    if (name === "uint16") return domainUInt16;
    if (name === "uint32") return domainUInt32;
    if (name === "uint64") return domainUInt64;
    if (name === "float32") return domainFloat32;
    if (name === "float64") return domainFloat64;
    throw new Error("Unknown type");
}
export function numeric(builder: mut<Builder>, name: string): uint32 { return plain(builder, new Kind(domain(name))); }
export function truth(builder: mut<Builder>): uint32 { return plain(builder, kindBoolean); }
export function text(builder: mut<Builder>): uint32 { return plain(builder, kindString); }
export function absence(builder: mut<Builder>): uint32 { return plain(builder, kindAbsence); }
export function nothing(builder: mut<Builder>): uint32 { return plain(builder, kindVoid); }

export function typeItem(builder: mut<Builder>, type: uint32): void { builder.typeList.append(typeAt(type)); }
export function parameter(builder: mut<Builder>, type: uint32, mode: uint32): void {
    builder.parameters.append(typeAt(type), passing(mode));
}

export function union(builder: mut<Builder>): uint32 {
    const type = builder.types.sortedUnion(builder.typeList);
    builder.typeList.clear();
    return type.position;
}

export function array(builder: mut<Builder>, element: uint32, length: uint32): uint32 {
    const size = builder.types.constant(Scalar.number(domainUInt32, new NumericBits(0, length)));
    let actuals = new IdList<TypeRow>();
    actuals.append(typeAt(element));
    actuals.append(size);
    return builder.types.library(kindFixedArray, actuals).position;
}

function resource(builder: mut<Builder>, kind: Kind, payload: uint32): uint32 {
    let actuals = new IdList<TypeRow>();
    actuals.append(typeAt(payload));
    return builder.types.library(kind, actuals).position;
}

export function shared(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindShared, payload); }
export function weak(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindWeak, payload); }
export function atomic(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindAtomic, payload); }
export function mutex(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindMutex, payload); }
export function guard(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindGuard, payload); }
export function task(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindTask, payload); }
export function sequence(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindSequence, payload); }
export function failure(builder: mut<Builder>): uint32 { return builder.types.library(kindError, new IdList<TypeRow>()).position; }

// A loan as the result comes from the first input.
function resultBinding(builder: mut<Builder>, mode: uint32): ResultBindingId {
    if (mode === 2) return builder.types.ownedBinding();
    const access = mode === 1 ? mutableMode : readMode;
    let binding = new ResultBinding(access);
    binding.append(0, new IdList<Declaration>(), new Provider(0, false, null), access, leafOrigin);
    return builder.types.internBinding(move(binding));
}

export function callable(builder: mut<Builder>, result: uint32, mode: uint32): uint32 {
    const binding = resultBinding(builder, mode);
    const type = builder.types.callable(builder.parameters, typeAt(result), binding);
    builder.parameters.clear();
    return type.position;
}

export function declared(builder: mut<Builder>, kind: Kind): TypeId {
    const declaration = new Id<Declaration>(builder.declarations);
    builder.declarations += 1;
    const none = new IdList<TypeRow>();
    return builder.types.nominal(declaration, none, kind);
}

export function index(builder: mut<Builder>, length: uint32): uint32 {
    const size = builder.types.constant(Scalar.number(domainUInt32, new NumericBits(0, length)));
    let actuals = new IdList<TypeRow>();
    actuals.append(size);
    return builder.types.library(kindFin, actuals).position;
}

export function view(builder: mut<Builder>): uint32 { return declared(builder, kindInterface).position; }

export function field(builder: mut<Builder>, name: string, type: uint32, mode: uint32): void {
    builder.fields.append(builder.rows.fields.add(new Field(origin(), name, typeAt(type), passing(mode))));
}

export function record(builder: mut<Builder>, name: string): uint32 {
    const type = declared(builder, kindNominal);
    layoutOf(builder, type, name);
    return type.position;
}

// A class whose fields follow.
export function declaredClass(builder: mut<Builder>): uint32 { return declared(builder, kindNominal).position; }
export function classFields(builder: mut<Builder>, type: uint32, name: string): void { layoutOf(builder, typeAt(type), name); }
function layoutOf(builder: mut<Builder>, type: TypeId, name: string): void {
    const fields = builder.rows.pool.run(builder.fields);
    builder.fields.clear();
    builder.rows.addClass(new ClassLayout(origin(), type, name, builder.reference, fields));
}

export function fieldPart(builder: mut<Builder>, position: uint32, type: uint32): void {
    builder.parts.append(builder.rows.parts.add(new FieldPart(position, typeAt(type))));
}

// `hook` is one more than the position of a function, or zero.
export function armPart(builder: mut<Builder>, type: uint32): void { builder.parts.append(builder.rows.parts.add(new ArmPart(typeAt(type)))); }
export function elementsPart(builder: mut<Builder>, type: uint32): void { builder.parts.append(builder.rows.parts.add(new ElementsPart(typeAt(type)))); }
export function payloadPart(builder: mut<Builder>, type: uint32): void { builder.parts.append(builder.rows.parts.add(new PayloadPart(typeAt(type)))); }
export function cleanup(builder: mut<Builder>, type: uint32, hook: uint32): void {
    const parts = builder.rows.pool.run(builder.parts);
    builder.parts.clear();
    builder.rows.addCleanup(new Cleanup(typeAt(type), hook === 0 ? null : new Id<InstanceKey>(hook - 1), parts));
}

// The body of one function while it is written.
export class Draft {
    // The origin of the first operation. The next ones follow.
    first: uint32;
    // 0 for an ordinary function, 1 for a task, 2 for a sequence.
    form: uint32;
    code: BodyRows;
    // The scopes that are open now, from outside to inside.
    scopes: IdList<ScopeMark>;
    steps: IdList<Step>;
    taken: IdList<Taken>;
    captured: IdList<Capture>;
    inputSlots: IdList<Slot>;
    captureSlots: IdList<Slot>;
    operations: IdList<OperationRow>;
    // Blocks that are written now, by the number of operations before each, and those that are complete.
    starts: Uint32Vector;
    firsts: Uint32Vector;
    counts: Uint32Vector;
    operands: List<Operand>;
    // What verify would have found out, for a body that it does not know yet.
    facts: Facts;
    byHand: boolean;
    released: IdList<ReleaseStep>;
    runs: List<Run<ReleaseStep>>;
    exits: IdList<ScopeExit>;
    changes: IdList<FlagChange>;
    arms: IdList<TypeRow>;
    set: Run<FlagChange> | null;
    // For each operation one more than the run of its previous value, and whether it completes.
    previous: Uint32Vector;
    completes: Uint32Vector;

    constructor(first: uint32) {
        this.first = first;
        this.facts = new Facts();
        this.byHand = false;
        this.released = new IdList<ReleaseStep>();
        this.runs = createList<Run<ReleaseStep>>();
        this.exits = new IdList<ScopeExit>();
        this.changes = new IdList<FlagChange>();
        this.arms = new IdList<TypeRow>();
        this.set = null;
        this.previous = new Uint32Vector(0xffff_ffff);
        this.completes = new Uint32Vector(0xffff_ffff);
        this.starts = new Uint32Vector(0xffff_ffff);
        this.firsts = new Uint32Vector(0xffff_ffff);
        this.counts = new Uint32Vector(0xffff_ffff);
        this.operands = createList<Operand>();
        this.form = 0;
        this.code = new BodyRows();
        this.scopes = new IdList<ScopeMark>();
        this.scopes.append(this.code.scopes.add(new ScopeMark()));
        this.steps = new IdList<Step>();
        this.taken = new IdList<Taken>();
        this.captured = new IdList<Capture>();
        this.inputSlots = new IdList<Slot>();
        this.captureSlots = new IdList<Slot>();
        this.operations = new IdList<OperationRow>();
    }
}

export function createDraft(first: uint32): Draft { return new Draft(first); }

// Slots and places.
function addSlot(draft: mut<Draft>, role: SlotRole, type: uint32, mode: uint32): Id<Slot> {
    const scope = draft.scopes.at(draft.scopes.count() - 1);
    return draft.code.slots.add(new Slot(role, typeAt(type), passing(mode), null, scope));
}

export function input(draft: mut<Draft>, type: uint32, mode: uint32): uint32 {
    const role = new InputSlot(draft.inputSlots.count());
    const slot = addSlot(draft, role, type, mode);
    draft.inputSlots.append(slot);
    return slot.position;
}

export function captureSlot(draft: mut<Draft>, type: uint32, mode: uint32): uint32 {
    const role = new CaptureSlot(draft.captureSlots.count());
    const slot = addSlot(draft, role, type, mode);
    draft.captureSlots.append(slot);
    return slot.position;
}

export function local(draft: mut<Draft>, type: uint32, mode: uint32): uint32 { return addSlot(draft, localSlot, type, mode).position; }
export function temporary(draft: mut<Draft>, type: uint32, mode: uint32): uint32 {
    return addSlot(draft, temporarySlot, type, mode).position;
}
export function output(draft: mut<Draft>, type: uint32, mode: uint32): uint32 { return addSlot(draft, resultSlot, type, mode).position; }

export function fieldStep(draft: mut<Draft>, position: uint32, type: uint32): void {
    draft.steps.append(draft.code.steps.add(new FieldStep(position, typeAt(type))));
}
export function elementStep(draft: mut<Draft>, index: uint32, type: uint32): void {
    draft.steps.append(draft.code.steps.add(new ElementStep(slotAt(index), typeAt(type))));
}
export function constantStep(draft: mut<Draft>, index: uint32, type: uint32): void {
    draft.steps.append(draft.code.steps.add(new ElementStep(new Id<Constant>(index), typeAt(type))));
}
export function armStep(draft: mut<Draft>, type: uint32): void { draft.steps.append(draft.code.steps.add(new ArmStep(typeAt(type)))); }
export function targetStep(draft: mut<Draft>, type: uint32): void {
    draft.steps.append(draft.code.steps.add(new TargetStep(typeAt(type))));
}

export function place(draft: mut<Draft>, root: uint32, type: uint32): uint32 {
    const steps = draft.code.pool.run(draft.steps);
    draft.steps.clear();
    return draft.code.places.add(new Place(slotAt(root), steps, typeAt(type))).position;
}

// A place in a constant of a module.
export function constantPlace(draft: mut<Draft>, constant: uint32, type: uint32): uint32 {
    const steps = draft.code.pool.run(draft.steps);
    draft.steps.clear();
    return draft.code.places.add(new Place(new Id<ModuleConstantKey>(constant), steps, typeAt(type))).position;
}

// Operations. Each is added to the block that is written now.
function add(draft: mut<Draft>, operation: Operation): void {
    const node = new Id<Node>(draft.first + draft.code.operations.count());
    draft.operations.append(draft.code.operations.add(new OperationRow(new Origin(node, roleWritten), operation)));
}

export function moves(draft: mut<Draft>, result: uint32, source: uint32): void { add(draft, new Move(slotAt(result), placeAt(source))); }
export function copies(draft: mut<Draft>, result: uint32, source: uint32): void {
    add(draft, new Copy(slotAt(result), placeAt(source), false));
}
export function lends(draft: mut<Draft>, result: uint32, source: uint32, mode: uint32): void {
    add(draft, new Borrow(slotAt(result), placeAt(source), passing(mode)));
}
export function writes(draft: mut<Draft>, destination: uint32, value: uint32): void {
    add(draft, new Write(placeAt(destination), slotAt(value)));
}
export function begins(draft: mut<Draft>, result: uint32, type: uint32): void { add(draft, new Begin(slotAt(result), typeAt(type))); }
export function completes(draft: mut<Draft>, object: uint32): void { add(draft, new Complete(slotAt(object))); }
// Blocks inside an operation, in the order in which it names them.
export function opens(draft: mut<Draft>): void { draft.starts.append(draft.operations.count()); }
export function ends(draft: mut<Draft>): void {
    const start = draft.starts.pop();
    let inside = new IdList<OperationRow>();
    for (let position = start; position < draft.operations.count(); position += 1) inside.append(draft.operations.at(position));
    draft.operations.truncate(start);
    const block = draft.code.block(inside);
    draft.firsts.append(block.first);
    draft.counts.append(block.count);
}
function lastBlock(draft: mut<Draft>): Block {
    const first = draft.firsts.pop();
    return new Block(first, draft.counts.pop());
}

export function readsPlace(draft: mut<Draft>, position: uint32): void { appendRow<Operand>(draft.operands, placeAt(position)); }
export function readsConstant(draft: mut<Draft>, position: uint32): void { appendRow<Operand>(draft.operands, new Id<Constant>(position)); }

export function chooses(draft: mut<Draft>): void {
    const no = lastBlock(draft);
    const yes = lastBlock(draft);
    const test = popRow(draft.operands);
    add(draft, new Choose(test, yes, no));
}
export function loop(draft: mut<Draft>): uint32 { return draft.code.loops.add(new LoopMark()).position; }
export function repeats(draft: mut<Draft>, mark: uint32): void {
    const step = lastBlock(draft);
    const body = lastBlock(draft);
    add(draft, new Loop(new Id<LoopMark>(mark), body, step));
}
export function suspends(draft: mut<Draft>, form: uint32): void { draft.form = form; }
export function starts(draft: mut<Draft>): void { add(draft, new Start()); }
export function awaits(draft: mut<Draft>, result: uint32, task: uint32): void { add(draft, new Await(result === 0 ? null : slotAt(result - 1), slotAt(task))); }
export function yields(draft: mut<Draft>, value: uint32): void { add(draft, new Yield(slotAt(value))); }
export function returns(draft: mut<Draft>): void { add(draft, new Leave(returnExit)); }
export function breaks(draft: mut<Draft>, mark: uint32): void { add(draft, new Leave(new BreakExit(new Id<LoopMark>(mark)))); }
export function continues(draft: mut<Draft>, mark: uint32): void { add(draft, new Leave(new ContinueExit(new Id<LoopMark>(mark)))); }

function operator(name: string): NumericOperator {
    if (name === "Add") return opAdd;
    if (name === "Subtract") return opSubtract;
    if (name === "Multiply") return opMultiply;
    if (name === "Divide") return opDivide;
    if (name === "Remainder") return opRemainder;
    if (name === "BitAnd") return opBitAnd;
    if (name === "BitOr") return opBitOr;
    if (name === "BitXor") return opBitXor;
    if (name === "ShiftLeft") return opShiftLeft;
    if (name === "ShiftRight") return opShiftRight;
    if (name === "Negate") return opNegate;
    if (name === "Positive") return opPositive;
    if (name === "Complement") return opComplement;
    throw new Error("Unknown operator");
}
function relation(name: string): Relation {
    if (name === "equal") return relationEqual;
    if (name === "not equal") return relationNotEqual;
    if (name === "less") return relationLess;
    if (name === "less or equal") return relationLessEqual;
    if (name === "greater") return relationGreater;
    if (name === "greater or equal") return relationGreaterEqual;
    throw new Error("Unknown relation");
}
function subject(name: string): CompareSubject {
    if (name === "truth") return compareTruth;
    if (name === "text") return compareText;
    if (name === "index") return compareIndex;
    return name === "identity" ? compareIdentity : domain(name);
}
export function computes(draft: mut<Draft>, result: uint32, name: string, type: string, checked: boolean): void {
    const right = popRow(draft.operands);
    const left = popRow(draft.operands);
    const known = operator(name);
    const operation = new NumericOperation(known, domain(type), policy(known, domain(type), checked));
    add(draft, new Arithmetic(slotAt(result), operation, left, right, arithmeticFails(operation, null, null)));
}
export function computesOne(draft: mut<Draft>, result: uint32, name: string, type: string, checked: boolean): void {
    const operand = popRow(draft.operands);
    const known = operator(name);
    const operation = new NumericOperation(known, domain(type), policy(known, domain(type), checked));
    add(draft, new Unary(slotAt(result), operation, operand, unaryFails(operation, null)));
}
export function converts(draft: mut<Draft>, result: uint32, from: string, to: string, checked: boolean): void {
    const operand = popRow(draft.operands);
    const conversion = new NumericConversion(domain(from), domain(to), checked ? modeChecked : modeWrapping);
    add(draft, new Convert(slotAt(result), conversion, operand, conversionFails(conversion, null)));
}
export function bounds(draft: mut<Draft>): void {
    const length = popRow(draft.operands);
    const index = popRow(draft.operands);
    add(draft, new Bound(index, length));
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
export function testedArm(draft: mut<Draft>, arm: uint32): void { draft.arms.append(typeAt(arm)); }
export function testsArms(draft: mut<Draft>, result: uint32, source: uint32): void {
    const run = draft.code.pool.run(draft.arms);
    draft.arms.clear();
    add(draft, new Test(slotAt(result), placeAt(source), run));
}

export function take(draft: mut<Draft>, value: uint32): void { draft.taken.append(draft.code.taken.add(slotAt(value))); }
export function takeConstant(draft: mut<Draft>, value: uint32): void { draft.taken.append(draft.code.taken.add(new Id<Constant>(value))); }

function calls(draft: mut<Draft>, result: uint32, target: Target): void {
    const inputs = draft.code.pool.run(draft.taken);
    draft.taken.clear();
    add(draft, new Call(result === 0 ? null : slotAt(result - 1), target, inputs));
}

// `result` is one more than the position of a slot, or zero.
export function callsInstance(draft: mut<Draft>, result: uint32, target: uint32): void { calls(draft, result, new Id<InstanceKey>(target)); }
export function callsValue(draft: mut<Draft>, result: uint32, callee: uint32): void { calls(draft, result, new ValueTarget(slotAt(callee))); }
export function callsExternal(draft: mut<Draft>, result: uint32, target: uint32): void { calls(draft, result, new Id<ExternalKey>(target)); }
export function callsConstant(draft: mut<Draft>, result: uint32, callee: uint32): void {
    calls(draft, result, new ValueTarget(new Id<Constant>(callee)));
}
function builtIn(name: string): BuiltIn {
    if (name === "shared") return builtShared;
    if (name === "atomic") return builtAtomic;
    if (name === "mutex") return builtMutex;
    if (name === "error") return builtError;
    if (name === "weaken") return builtWeaken;
    if (name === "upgrade") return builtUpgrade;
    if (name === "load") return builtLoad;
    return name === "store" ? builtStore : builtLock;
}
export function callsBuiltIn(draft: mut<Draft>, result: uint32, name: string, type: uint32): void {
    calls(draft, result, new BuiltInTarget(builtIn(name), typeAt(type)));
}
export function buildsArray(draft: mut<Draft>, result: uint32, type: uint32): void {
    const elements = draft.code.pool.run(draft.taken);
    draft.taken.clear();
    add(draft, new ArrayBuild(slotAt(result), typeAt(type), elements));
}
export function fillsArray(draft: mut<Draft>, result: uint32, type: uint32): void { add(draft, new ArrayFill(slotAt(result), typeAt(type))); }
export function widens(draft: mut<Draft>, result: uint32, from: uint32, to: uint32): void {
    const last = draft.taken.pop();
    const value: Taken = draft.code.taken.at(last);
    add(draft, new Widen(slotAt(result), typeAt(from), typeAt(to), value));
}
export function writesConstant(draft: mut<Draft>, destination: uint32, value: uint32): void {
    add(draft, new Write(placeAt(destination), new Id<Constant>(value)));
}
export function callsMember(draft: mut<Draft>, result: uint32, member: uint32): void { calls(draft, result, new SlotTarget(member)); }

export function capture(draft: mut<Draft>, value: uint32, source: uint32): void {
    draft.captured.append(draft.code.captures.add(new Capture(slotAt(value), placeAt(source))));
}

export function closes(draft: mut<Draft>, result: uint32, body: uint32): void {
    const captures = draft.code.pool.run(draft.captured);
    draft.captured.clear();
    add(draft, new ClosureBuild(slotAt(result), new Id<ClosureKey>(body), captures));
}

export function shows(draft: mut<Draft>, result: uint32, delivery: uint32, mode: uint32): void {
    const last = draft.taken.pop();
    const value: Taken = draft.code.taken.at(last);
    add(draft, new InterfaceBuild(slotAt(result), new Id<DeliveryKey>(delivery), value, passing(mode)));
}

// Scopes, and what they release.
export function scope(draft: mut<Draft>): uint32 {
    const mark = draft.code.scopes.add(new ScopeMark());
    draft.scopes.append(mark);
    return mark.position;
}
export function scoped(draft: mut<Draft>, mark: uint32): void {
    const body = lastBlock(draft);
    const outside = draft.scopes.count() - 1;
    draft.scopes.truncate(outside);
    add(draft, new Scope(new Id<ScopeMark>(mark), body));
}
export function protects(draft: mut<Draft>, error: uint32, pending: uint32): void {
    let finalizer: Finalizer | null = null;
    if (pending !== 0) finalizer = new Finalizer(slotAt(pending - 1), lastBlock(draft));
    let handler: Handler | null = null;
    if (error !== 0) handler = new Handler(slotAt(error - 1), lastBlock(draft));
    const body = lastBlock(draft);
    add(draft, new Protect(body, handler, finalizer));
}
export function raises(draft: mut<Draft>, error: uint32): void { add(draft, new Leave(new ThrowExit(slotAt(error)))); }
export function errorSlot(draft: mut<Draft>, type: uint32): uint32 { return addSlot(draft, new SlotUse("error"), type, 2).position; }
export function operationCount(draft: Draft): uint32 { return draft.code.operations.count(); }
export function lastOperation(draft: Draft): uint32 { return draft.code.operations.count() - 1; }

// `flag` is one more than a flag, or zero. An arm is one more than a type, and `union` the place that has it.
// The arms were given to `testedArm`. Without them `union` is not used.
export function release(draft: mut<Draft>, source: uint32, type: uint32, flag: uint32, union: uint32): uint32 {
    if (draft.arms.count() !== 0) {
        const run = draft.facts.pool.run(draft.arms);
        draft.arms.clear();
        return draft.facts.releases.add(new Release(placeAt(source), typeAt(type), new ByArm(placeAt(union), run), false)).position;
    }
    if (flag !== 0) return draft.facts.releases.add(new Release(placeAt(source), typeAt(type), new ByFlag(new Id<Flag>(flag - 1)), false)).position;
    return draft.facts.releases.add(new Release(placeAt(source), typeAt(type), always, false)).position;
}
export function plainRelease(draft: mut<Draft>, source: uint32, type: uint32): uint32 {
    return draft.facts.releases.add(new Release(placeAt(source), typeAt(type), always, true)).position;
}
export function either(draft: mut<Draft>, flag: uint32, first: uint32, second: uint32): uint32 {
    const yes = rowAt(draft.runs, first);
    const no = rowAt(draft.runs, second);
    return draft.facts.releases.add(new Either(new Id<Flag>(flag), yes, no)).position;
}
export function step(draft: mut<Draft>, release: uint32): void { draft.released.append(new Id<ReleaseStep>(release)); }
export function steps(draft: mut<Draft>): uint32 {
    const run = draft.facts.pool.run(draft.released);
    draft.released.clear();
    appendRow(draft.runs, run);
    return rowCount(draft.runs) - 1;
}
function way(name: string): EdgeWay {
    if (name === "completed") return wayCompleted;
    if (name === "failed") return wayFailed;
    if (name === "closed") return wayClosed;
    if (name === "left") return wayLeft;
    if (name === "yes") return wayYes;
    return name === "no" ? wayNo : wayReleased;
}
export function exit(draft: mut<Draft>, mark: uint32, operation: uint32, name: string, run: uint32): void {
    const edge = new Edge(new Id<OperationRow>(operation), way(name));
    const list = rowAt(draft.runs, run);
    draft.exits.append(draft.facts.exits.add(new ScopeExit(new Id<ScopeMark>(mark), edge, list)));
}
// All exits of the next scope are there.
export function exits(draft: mut<Draft>): void {
    const run = draft.facts.pool.run(draft.exits);
    draft.exits.clear();
    draft.facts.scopes.append(run);
}
// `unless` is one more than the number of a flag, or zero.
export function change(draft: mut<Draft>, operation: uint32, name: string, unless: uint32): void {
    const edge = new Edge(new Id<OperationRow>(operation), way(name));
    draft.changes.append(draft.facts.changes.add(new FlagChange(edge, unless === 0 ? null : new Id<Flag>(unless - 1))));
}
export function flagSet(draft: mut<Draft>): void {
    draft.set = draft.facts.pool.run(draft.changes);
    draft.changes.clear();
}
export function flagClear(draft: mut<Draft>, scope: uint32, start: boolean): void {
    const clear = draft.facts.pool.run(draft.changes);
    draft.changes.clear();
    const set = draft.set;
    if (set === null) return;
    draft.facts.flags.add(new Flag(new Id<ScopeMark>(scope), start, set, clear));
}
export function operationFacts(draft: mut<Draft>, previous: uint32, completes: boolean): void {
    draft.byHand = true;
    draft.previous.append(previous);
    draft.completes.append(completes ? 1 : 0);
}

// Functions. `result` is one more than the position of a slot, or zero.
function signature(builder: mut<Builder>, draft: Draft, type: uint32, mode: uint32): CallSignature {
    let inputs = new IdList<Input>();
    for (let position: uint32 = 0; position < draft.inputSlots.count(); position += 1) {
        const slot = draft.code.slots.at(draft.inputSlots.at(position));
        inputs.append(builder.rows.inputs.add(new Input(slot.type, slot.content)));
    }
    const run = builder.rows.pool.run(inputs);
    return new CallSignature(run, typeAt(type), passing(mode), builder.types.ownedBinding());
}

// The facts of the operations that have none yet: nothing waits, nothing is released, and the operation completes.
export function plainFacts(facts: mut<Facts>, count: uint32): void {
    const releases = facts.pool.run(new IdList<ReleaseStep>());
    const live = facts.pool.run(new IdList<LivePlace>());
    const continuations = facts.pool.run(new IdList<Continuation>());
    while (facts.operations.count() < count) facts.operations.append(new OperationFacts(true, true, releases, live, continuations));
}

function finish(draft: owned<Draft>, result: uint32, rows: ProgramRows): Verified {
    const root = draft.code.block(draft.operations);
    const inputs = draft.code.pool.run(draft.inputSlots);
    const captures = draft.code.pool.run(draft.captureSlots);
    const empty = new BodyRows();
    const code = move(draft.code);
    draft.code = move(empty);
    const body = new Body(move(code), inputs, captures, result === 0 ? null : slotAt(result - 1), root);
    if (!draft.byHand) return checked(move(body), rows);
    const none = new Facts();
    let facts = move(draft.facts);
    draft.facts = move(none);
    const nothing = facts.pool.run(new IdList<ReleaseStep>());
    const live = facts.pool.run(new IdList<LivePlace>());
    const continuations = facts.pool.run(new IdList<Continuation>());
    for (let position: uint32 = 0; position < draft.previous.count(); position += 1) {
        const known = draft.previous.at(position);
        const previous = known === 0 ? nothing : rowAt(draft.runs, known - 1);
        facts.operations.append(new OperationFacts(true, draft.completes.at(position) !== 0, previous, live, continuations));
    }
    plainFacts(facts, body.rows.operations.count());
    while (facts.scopes.count() < body.rows.scopes.count()) facts.scopes.append(facts.pool.run(new IdList<ScopeExit>()));
    return new Verified(move(body), move(facts));
}

function bodyForm(number: uint32): BodyForm {
    if (number === 0) return ordinaryForm;
    return number === 1 ? taskForm : sequenceForm;
}

export function instance(builder: mut<Builder>, draft: owned<Draft>, name: string, result: uint32, type: uint32, mode: uint32): uint32 {
    const form = bodyForm(draft.form);
    const header = signature(builder, draft, type, mode);
    const position = builder.rows.instances.count();
    const named = definition(builder, name);
    const code = finish(move(draft), result, builder.rows);
    builder.rows.instances.append(new Instance(named, form, header, move(code)));
    return position;
}

export function closure(builder: mut<Builder>, draft: owned<Draft>, result: uint32, type: uint32, mode: uint32): uint32 {
    const form = bodyForm(draft.form);
    const header = signature(builder, draft, type, mode);
    const position = builder.rows.closures.count();
    const code = finish(move(draft), result, builder.rows);
    builder.rows.closures.append(new Closure(origin(), form, header, move(code)));
    return position;
}

export function member(builder: mut<Builder>, instance: uint32): void { builder.functions.append(new Id<InstanceKey>(instance)); }

export function delivery(builder: mut<Builder>, concrete: uint32, seen: uint32): uint32 {
    const functions = builder.rows.pool.run(builder.functions);
    builder.functions.clear();
    const position = builder.rows.deliveries.count();
    builder.rows.deliveries.append(new Delivery(typeAt(concrete), typeAt(seen), functions));
    return position;
}

// Constants. An aggregate takes the parts that were added before it.
export function numberValue(builder: mut<Builder>, name: string, high: uint32, low: uint32): uint32 {
    const type = builder.types.primitive(new Kind(domain(name)));
    return builder.rows.constants.add(new ScalarConstant(type, Scalar.number(domain(name), new NumericBits(high, low)))).position;
}
export function truthValue(builder: mut<Builder>, value: boolean): uint32 {
    const type = builder.types.primitive(kindBoolean);
    return builder.rows.constants.add(new ScalarConstant(type, Scalar.logical(value))).position;
}
export function textValue(builder: mut<Builder>, value: string): uint32 { return builder.rows.constants.add(new TextConstant(value)).position; }
export function absentValue(builder: mut<Builder>): uint32 {
    const type = builder.types.primitive(kindAbsence);
    return builder.rows.constants.add(new AbsentConstant(type)).position;
}
export function functionValue(builder: mut<Builder>, type: uint32, instance: uint32): uint32 {
    return builder.rows.constants.add(new CallableConstant(typeAt(type), new Id<InstanceKey>(instance))).position;
}
export function externalValue(builder: mut<Builder>, type: uint32, external: uint32): uint32 {
    return builder.rows.constants.add(new CallableConstant(typeAt(type), new Id<ExternalKey>(external))).position;
}
export function component(builder: mut<Builder>, constant: uint32): void { builder.components.append(new Id<Constant>(constant)); }
export function aggregate(builder: mut<Builder>, type: uint32): uint32 {
    const parts = builder.rows.pool.run(builder.components);
    builder.components.clear();
    return builder.rows.constants.add(new AggregateConstant(typeAt(type), parts)).position;
}
// An array of zeros, except for the elements that were changed before it.
export function changed(builder: mut<Builder>, position: uint32, constant: uint32): void {
    builder.changes.append(builder.rows.changes.add(new ChangedElement(position, new Id<Constant>(constant))));
}
export function filled(builder: mut<Builder>, type: uint32): uint32 {
    const run = builder.rows.pool.run(builder.changes);
    builder.changes.clear();
    return builder.rows.constants.add(new FilledConstant(typeAt(type), run)).position;
}
export function moduleConstant(builder: mut<Builder>, name: string, type: uint32, value: uint32): uint32 {
    const position = builder.rows.moduleConstants.count();
    const named = definition(builder, name);
    builder.rows.moduleConstants.append(new ModuleConstant(named, typeAt(type), new Id<Constant>(value)));
    return position;
}

