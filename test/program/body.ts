import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Body, BodyRows, Result } from "@core/bodies/body";
import { ArrayBuild, ArrayFill, Begin, Capture, ClosureBuild, Complete, InterfaceBuild, Widen } from "@core/operations/build";
import { BuiltInTarget, Call, SlotTarget, type Target, ValueTarget } from "@core/operations/call";
import { type BuiltIn, builtAtomic, builtError, builtGet, builtLoad, builtLock, builtMutex, builtPart, builtShared, builtStore, builtUpgrade, builtWeaken } from "@types/builtins/operations";
import { Arithmetic, Bound, Compare, Convert, Not, Test, Unary } from "@core/operations/compute";
import type { Constant } from "@core/storage/constant";
import { Await, BreakExit, Choose, ContinueExit, Finalizer, Handler, Leave, Loop, Protect, ReturnExit, Scope, Start, ThrowExit, Yield } from "@core/operations/control";
import { Edge, type EdgeWay, wayClosed, wayCompleted, wayFailed, wayLeft, wayNo, wayReleased, wayYes } from "@core/bodies/edge";
import { Block } from "@core/storage/block";
import type { ClosureKey, DeliveryKey, ExternalKey, InstanceKey, ModuleConstantKey } from "@core/storage/key";
import { LoopMark, ScopeMark } from "@core/storage/marks";
import { type Operation, OperationRow } from "@core/operations/operation";
import { NamedElement, OtherElements, Unpack, UnpackList } from "@core/operations/parts";
import { ArmStep, ElementStep, FieldStep, MemberField, SharedStep, type Operand, Place, type Step, type Taken, TargetStep } from "@core/storage/place";
import { CaptureSlot, InputSlot, localSlot, resultSlot, Slot, type SlotRole, temporarySlot } from "@core/storage/slot";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "@core/operations/transfer";
import { always, ByFlag, type Continuation, Either, Flag, FlagChange, type LivePlace, Release, ReleaseList, type ReleaseListId,
    type ReleaseStep, ScopeExit } from "@core/bodies/release";
import { Run } from "@core/storage/run";
import { Facts, OperationFacts, Outcome, Verified } from "@core/bodies/verified";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { appendRow, createList, type List, popRow } from "@platform/list";
import type { Node } from "@syntax/nodes/node";
import { type NumericOperator, opAdd, opBitAnd, opBitOr, opBitXor, opComplement, opDivide, opMultiply, opNegate, opPositive, opRemainder,
    opShiftLeft, opShiftRight, opSubtract } from "@syntax/tokens/operators";
import { compareIdentity, type CompareSubject, compareText, compareTruth, modeChecked, modeWrapping, NumericConversion, NumericOperation,
    policy, type Relation, relationEqual, relationGreater, relationGreaterEqual, relationLess, relationLessEqual, relationNotEqual } from "@types/domains/operators";
import type { TypeRow } from "@types/rows/type-rows";
import { move, type mut, type owned, type uint32 } from "tsonic/core";
import { Error } from "tsonic/resources";
import { domain, origin, passing, typeAt } from "./build.js";

// The body of one function while it is written.
export class Draft {
    // 0 for an ordinary function, 1 for a task, 2 for a sequence.
    form: uint32;
    code: BodyRows;
    steps: IdList<Step>;
    taken: IdList<Taken>;
    captured: IdList<Capture>;
    members: IdList<MemberField>;
    parts: IdList<Slot>;
    named: IdList<NamedElement>;
    width: uint32;
    inputSlots: IdList<Slot>;
    captureSlots: IdList<Slot>;
    // The scopes that are written now.
    scopes: IdList<ScopeMark>;
    operations: IdList<OperationRow>;
    // Blocks that are written now, by the number of operations before each, and those that are complete.
    starts: Uint32Vector;
    firsts: Uint32Vector;
    counts: Uint32Vector;
    operands: List<Operand>;
    // What verify would have found out.
    facts: Facts;
    exits: IdList<ScopeExit>;
    changes: IdList<FlagChange>;
    set: Run<FlagChange> | null;
    // For each operation the list of its previous value.
    previous: Uint32Vector;

    constructor() {
        this.facts = new Facts();
        this.exits = new IdList<ScopeExit>();
        this.changes = new IdList<FlagChange>();
        this.set = null;
        this.previous = new Uint32Vector(0xffff_ffff);
        this.starts = new Uint32Vector(0xffff_ffff);
        this.firsts = new Uint32Vector(0xffff_ffff);
        this.counts = new Uint32Vector(0xffff_ffff);
        this.operands = createList<Operand>();
        this.form = 0;
        let code = new BodyRows();
        const root = code.scopes.add(new ScopeMark());
        this.scopes = new IdList<ScopeMark>();
        this.scopes.append(root);
        this.code = move(code);
        this.steps = new IdList<Step>();
        this.taken = new IdList<Taken>();
        this.captured = new IdList<Capture>();
        this.members = new IdList<MemberField>();
        this.parts = new IdList<Slot>();
        this.named = new IdList<NamedElement>();
        this.width = 0;
        this.inputSlots = new IdList<Slot>();
        this.captureSlots = new IdList<Slot>();
        this.operations = new IdList<OperationRow>();
    }
}

export function createDraft(): Draft { return new Draft(); }

// Slots and places.
function placeAt(position: uint32): Id<Place> { return new Id<Place>(position); }
export function slotAt(position: uint32): Id<Slot> { return new Id<Slot>(position); }
function addSlot(draft: mut<Draft>, role: SlotRole, type: uint32, mode: uint32): Id<Slot> {
    return draft.code.slots.add(new Slot(role, typeAt(type), passing(mode), null, draft.scopes.at(draft.scopes.count() - 1)));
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
    draft.steps.append(draft.code.steps.add(new ElementStep(slotAt(index), typeAt(type), null)));
}
export function constantStep(draft: mut<Draft>, index: uint32, type: uint32): void {
    draft.steps.append(draft.code.steps.add(new ElementStep(new Id<Constant>(index), typeAt(type), null)));
}
export function armStep(draft: mut<Draft>, type: uint32): void { draft.steps.append(draft.code.steps.add(new ArmStep(typeAt(type)))); }
export function memberField(draft: mut<Draft>, member: uint32, position: uint32): void {
    draft.members.append(draft.code.members.add(new MemberField(typeAt(member), position)));
}
export function sharedStep(draft: mut<Draft>, name: string, type: uint32): void {
    const members = draft.code.pool.run(draft.members);
    draft.members.clear();
    draft.steps.append(draft.code.steps.add(new SharedStep(name, typeAt(type), members)));
}
export function targetStep(draft: mut<Draft>, type: uint32): void {
    draft.steps.append(draft.code.steps.add(new TargetStep(typeAt(type))));
}

export function place(draft: mut<Draft>, root: uint32, type: uint32): uint32 {
    const steps = draft.code.pool.run(draft.steps);
    draft.steps.clear();
    return draft.code.places.add(new Place(slotAt(root), steps, typeAt(type))).position;
}

// A constant of a module, as a place without steps.
export function constantPlace(draft: mut<Draft>, constant: uint32, type: uint32): uint32 {
    const steps = draft.code.pool.run(draft.steps);
    draft.steps.clear();
    return draft.code.places.add(new Place(new Id<ModuleConstantKey>(constant), steps, typeAt(type))).position;
}

// Operations. Each is added to the block that is written now.
function add(draft: mut<Draft>, operation: Operation): void {
    draft.operations.append(draft.code.operations.add(new OperationRow(origin(), operation)));
}

export function moves(draft: mut<Draft>, result: uint32, source: uint32): void { add(draft, new Move(slotAt(result), placeAt(source))); }
export function copies(draft: mut<Draft>, result: uint32, source: uint32): void {
    add(draft, new Copy(slotAt(result), placeAt(source), false));
}
export function lends(draft: mut<Draft>, result: uint32, source: uint32, mode: uint32): void {
    const view = draft.code.places.at(placeAt(source)).type;
    add(draft, new Borrow(slotAt(result), placeAt(source), passing(mode), view));
}
export function writes(draft: mut<Draft>, destination: uint32, value: uint32): void {
    add(draft, new Write(placeAt(destination), slotAt(value), null));
}
export function pins(draft: mut<Draft>, result: uint32, source: uint32): void { add(draft, new Pin(slotAt(result), placeAt(source))); }
export function unpins(draft: mut<Draft>, pin: uint32): void { add(draft, new Unpin(slotAt(pin))); }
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
export function returns(draft: mut<Draft>, result: uint32): void {
    const exit = new ReturnExit(result === 0 ? null : slotAt(result - 1));
    add(draft, new Leave(exit));
}
export function breaks(draft: mut<Draft>, mark: uint32): void { add(draft, new Leave(new BreakExit(new Id<LoopMark>(mark)))); }
export function continues(draft: mut<Draft>, mark: uint32): void { add(draft, new Leave(new ContinueExit(new Id<LoopMark>(mark)))); }

export function operator(name: string): NumericOperator {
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
    return name === "identity" ? compareIdentity : domain(name);
}
// `mode` is wrapping, checked, or sure for a checked operation that cannot fail.
export function computes(draft: mut<Draft>, result: uint32, name: string, type: string, mode: string): void {
    const right = popRow(draft.operands);
    const left = popRow(draft.operands);
    const known = operator(name);
    const operation = new NumericOperation(known, domain(type), policy(known, domain(type), mode !== "wrapping"));
    add(draft, new Arithmetic(slotAt(result), operation, left, right, mode !== "sure"));
}
export function computesOne(draft: mut<Draft>, result: uint32, name: string, type: string, mode: string): void {
    const operand = popRow(draft.operands);
    const known = operator(name);
    add(draft, new Unary(slotAt(result), new NumericOperation(known, domain(type), policy(known, domain(type), mode !== "wrapping")), operand, mode !== "sure"));
}
export function converts(draft: mut<Draft>, result: uint32, from: string, to: string, mode: string): void {
    const operand = popRow(draft.operands);
    add(draft, new Convert(slotAt(result), new NumericConversion(domain(from), domain(to), mode === "wrapping" ? modeWrapping : modeChecked), operand, mode !== "sure"));
}
export function bounds(draft: mut<Draft>): void {
    const length = popRow(draft.operands);
    const index = popRow(draft.operands);
    add(draft, new Bound(index, length, new Id<Node>(0), true, false));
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
export function testsArm(draft: mut<Draft>, result: uint32, source: uint32, arm: uint32 | null): void {
    let arms = new IdList<TypeRow>();
    if (arm !== null) arms.append(typeAt(arm));
    const run = draft.code.pool.run(arms);
    const view = draft.code.places.at(placeAt(source)).type;
    add(draft, new Test(slotAt(result), placeAt(source), run, null, view));
}


export function part(draft: mut<Draft>, slot: uint32): void { draft.parts.append(slotAt(slot)); }
export function unpacks(draft: mut<Draft>, value: uint32): void {
    const parts = draft.code.pool.run(draft.parts);
    draft.parts.clear();
    add(draft, new Unpack(slotAt(value), parts));
}
export function namedPart(draft: mut<Draft>, position: uint32, slot: uint32): void {
    draft.named.append(draft.code.elements.add(new NamedElement(position, slotAt(slot))));
}
// A slot that can be missing is one more than its position, or zero. The width was given with `width`.
export function unpacksList(draft: mut<Draft>, value: uint32, count: uint32, skipped: uint32, tail: uint32): void {
    const named = draft.code.pool.run(draft.named);
    draft.named.clear();
    const others = new OtherElements(skipped === 0 ? null : slotAt(skipped - 1), tail === 0 ? null : slotAt(tail - 1));
    const positions = draft.width;
    add(draft, new UnpackList(slotAt(value), count === 0 ? null : slotAt(count - 1), positions, named, others));
}
export function width(draft: mut<Draft>, positions: uint32): void { draft.width = positions; }

export function take(draft: mut<Draft>, value: uint32): void { draft.taken.append(draft.code.taken.add(slotAt(value))); }
export function takeConstant(draft: mut<Draft>, value: uint32): void { draft.taken.append(draft.code.taken.add(new Id<Constant>(value))); }

function calls(draft: mut<Draft>, result: uint32, target: Target): void {
    const inputs = draft.code.pool.run(draft.taken);
    draft.taken.clear();
    add(draft, new Call(result === 0 ? null : slotAt(result - 1), target, inputs));
}

// `result` is one more than the position of a slot, or zero.
export function callsInstance(draft: mut<Draft>, result: uint32, target: uint32): void { calls(draft, result, new Id<InstanceKey>(target)); }
export function callsValue(draft: mut<Draft>, result: uint32, callee: uint32): void { calls(draft, result, new ValueTarget(slotAt(callee), null, false)); }
export function callsExternal(draft: mut<Draft>, result: uint32, target: uint32): void { calls(draft, result, new Id<ExternalKey>(target)); }
export function callsConstant(draft: mut<Draft>, result: uint32, callee: uint32): void {
    calls(draft, result, new ValueTarget(new Id<Constant>(callee), null, false));
}
function builtIn(name: string): BuiltIn {
    if (name === "get") return builtGet;
    if (name === "part") return builtPart;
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
    calls(draft, result, new BuiltInTarget(builtIn(name), typeAt(type), null));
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
    add(draft, new Write(placeAt(destination), new Id<Constant>(value), null));
}
export function callsMember(draft: mut<Draft>, result: uint32, member: uint32): void { calls(draft, result, new SlotTarget(member)); }

export function capture(draft: mut<Draft>, value: uint32, source: uint32): void {
    draft.captured.append(draft.code.captures.add(new Capture(slotAt(value), placeAt(source), origin())));
}

export function closes(draft: mut<Draft>, result: uint32, body: uint32): void {
    const captures = draft.code.pool.run(draft.captured);
    draft.captured.clear();
    add(draft, new ClosureBuild(slotAt(result), new Id<ClosureKey>(body), captures));
}

export function shows(draft: mut<Draft>, result: uint32, delivery: uint32, value: uint32, mode: uint32): void {
    add(draft, new InterfaceBuild(slotAt(result), new Id<DeliveryKey>(delivery), slotAt(value), passing(mode)));
}

// Scopes, and what they release.
export function scope(draft: mut<Draft>): uint32 {
    const mark = draft.code.scopes.add(new ScopeMark());
    draft.scopes.append(mark);
    return mark.position;
}
export function scoped(draft: mut<Draft>, mark: uint32): void {
    const body = lastBlock(draft);
    draft.scopes.pop();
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
export function errorSlot(draft: mut<Draft>, type: uint32): uint32 { return addSlot(draft, localSlot, type, 2).position; }
export function lastOperation(draft: Draft): uint32 { return draft.code.operations.count() - 1; }

export function listAt(number: uint32): ReleaseListId | null { return number === 0 ? null : new Id<ReleaseList>(number - 1); }
// `flag` is one more than a flag, or zero.
export function release(draft: mut<Draft>, source: uint32, type: uint32, flag: uint32): uint32 {
    if (flag !== 0) return draft.facts.releases.add(new Release(placeAt(source), typeAt(type), new ByFlag(new Id<Flag>(flag - 1)), false)).position;
    return draft.facts.releases.add(new Release(placeAt(source), typeAt(type), always, false)).position;
}
export function either(draft: mut<Draft>, flag: uint32, first: uint32, second: uint32): uint32 {
    return draft.facts.releases.add(new Either(new Id<Flag>(flag), listAt(first), listAt(second))).position;
}
// Lists have numbers from one, and zero is the empty one.
export function list(draft: mut<Draft>, release: uint32, rest: uint32): uint32 {
    return draft.facts.lists.add(new ReleaseList(new Id<ReleaseStep>(release), listAt(rest))).position + 1;
}
function way(name: string): EdgeWay {
    if (name === "completed") return wayCompleted;
    if (name === "failed") return wayFailed;
    if (name === "closed") return wayClosed;
    if (name === "left") return wayLeft;
    if (name === "yes") return wayYes;
    return name === "no" ? wayNo : wayReleased;
}
export function exit(draft: mut<Draft>, mark: uint32, operation: uint32, name: string, releases: uint32): void {
    const edge = new Edge(new Id<OperationRow>(operation), way(name));
    draft.exits.append(draft.facts.exits.add(new ScopeExit(new Id<ScopeMark>(mark), edge, listAt(releases))));
}
// All exits of the next scope are there. The first one is the root scope.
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
export function operationFacts(draft: mut<Draft>, previous: uint32): void {
    draft.previous.append(previous);
}

// The facts of the operations that have none yet: nothing waits, nothing is released, and the operation completes.
export function plainFacts(facts: mut<Facts>, rows: BodyRows): void {
    const live = facts.pool.run(new IdList<LivePlace>());
    const continuations = facts.pool.run(new IdList<Continuation>());
    while (facts.operations.count() < rows.operations.count()) {
        facts.operations.append(new OperationFacts(new Outcome(true, true, true, false), null, live, continuations));
        facts.spare.append(false);
    }
    const exits = facts.pool.run(new IdList<ScopeExit>());
    while (facts.scopes.count() < rows.scopes.count()) facts.scopes.append(exits);
}

export function finish(draft: owned<Draft>, result: uint32): Verified {
    const root = draft.code.block(draft.operations);
    const inputs = draft.code.pool.run(draft.inputSlots);
    const captures = draft.code.pool.run(draft.captureSlots);
    const empty = new BodyRows();
    const code = move(draft.code);
    draft.code = move(empty);
    const slot = result === 0 ? null : code.slots.at(slotAt(result - 1));
    const given = slot === null ? null : new Result(slot.type, slot.content);
    const body = new Body(move(code), inputs, captures, given, root);
    const none = new Facts();
    let facts = move(draft.facts);
    draft.facts = move(none);
    const live = facts.pool.run(new IdList<LivePlace>());
    const continuations = facts.pool.run(new IdList<Continuation>());
    for (let position: uint32 = 0; position < draft.previous.count(); position += 1) {
        const previous = listAt(draft.previous.at(position));
        facts.operations.append(new OperationFacts(new Outcome(true, true, true, false), previous, live, continuations));
        facts.spare.append(false);
    }
    plainFacts(facts, body.rows);
    return new Verified(move(body), move(facts));
}
