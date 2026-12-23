import { Id } from "../../src/base/id.js";
import { Arena } from "../../src/base/arena.js";
import { IdList } from "../../src/base/id-list.js";
import type { Block } from "../../src/core/block.js";
import { type Body, Result } from "../../src/core/body.js";
import { Builder } from "../../src/core/builder.js";
import { ArrayBuild, Begin, Capture, ClosureBuild, Complete } from "../../src/core/build.js";
import { BuiltInTarget, Call, type Target, ValueTarget } from "../../src/core/call.js";
import { builtLock, builtShared } from "../../src/types/operations.js";
import { Arithmetic, Test } from "../../src/core/compute.js";
import type { Constant, ConstantId } from "../../src/core/constant.js";
import { Advance, Await, BreakExit, Choose, ContinueExit, Finalizer, Handler, Leave, Loop, Protect, ReturnExit, Scope, Start, ThrowExit, Yield } from "../../src/core/control.js";
import { type BodyForm, ordinaryForm, sequenceForm } from "../../src/core/function.js";
import { type BodyId, ClosureKey, type ExternalId, ExternalKey, type InstanceId, InstanceKey } from "../../src/core/key.js";
import { Field } from "../../src/core/layout.js";
import type { LoopMark, ScopeMark } from "../../src/core/marks.js";
import { type Operation, OperationRow } from "../../src/core/operation.js";
import { Origin, roleClosing, roleReceiver, roleWritten } from "../../src/core/origin.js";
import { ElementStep, FieldStep, type Operand, Place, type PlaceId, type Step, type Taken, TargetStep } from "../../src/core/place.js";
import { ByFlag, type Continuation, Either, type Flag, type FlagChange, type LivePlace, Release, type ReleaseListId, type ReleaseStep, type ScopeExit } from "../../src/core/release.js";
import { Run } from "../../src/core/run.js";
import { localSlot, Slot, type SlotId, SlotName } from "../../src/core/slot.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../../src/core/transfer.js";
import type { Facts, OperationFacts, Verified } from "../../src/core/verified.js";
import { Counter } from "../../src/diagnostics/counter.js";
import type { Diagnostics } from "../../src/diagnostics/diagnostics.js";
import { diagnosticCode } from "../../src/diagnostics/detail.js";
import { budgetWork } from "../../src/diagnostics/dimensions.js";
import { Location, type SourceIndex } from "../../src/diagnostics/location.js";
import { Reports } from "../../src/diagnostics/reports.js";
import { domainInt32 } from "../../src/names/standard.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type origins, type owned, type uint32 } from "../../src/platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../src/platform/list.js";
import { SourceText } from "../../src/platform/text.js";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "../../src/source/limits.js";
import { Position } from "../../src/source/position.js";
import { ModuleKey, SourcePaths, UnitSource } from "../../src/source/project.js";
import { Span } from "../../src/source/span.js";
import type { Node } from "../../src/syntax/node.js";
import { opAdd } from "../../src/syntax/operators.js";
import { modeChecked, modeWrapping, NumericOperation } from "../../src/types/operators.js";
import { type Input, mutablePassing, ownedPassing, type PassingMode, readPassing, type TypeId, type TypeRow } from "../../src/types/type-rows.js";
import { type Effects, solve, Summaries } from "../../src/verify/effects.js";
import { type Duty, dutyFinish, dutyNothing, dutyPlain, dutyRelease, type Evidence, LoanPosition,
    OriginPromise } from "../../src/verify/evidence.js";
import { Handover } from "../../src/verify/handover.js";
import { Demands, instanceOwner, ownerOf } from "../../src/verify/demands.js";
import { scan } from "../../src/verify/scan.js";
import { Threads } from "../../src/verify/threads.js";
import { verify } from "../../src/verify/verify.js";

// Bodies from plain numbers. The operation in row n has node n. The closing brace of a scope is at closings + n, the name
// of slot n at names + n, and field f of type t at fields + 20 * t + f.
const closings: uint32 = 5000;
const names: uint32 = 10000;
const fields: uint32 = 15000;
const routines: uint32 = 18000;
const yes: uint32 = 1;
const own: uint32 = 9;

class Member implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly content: PassingMode;

    constructor(type: TypeId, content: PassingMode) {
        this.type = type;
        this.content = content;
    }
}

// An array has one member, its elements.
class Shape {
    readonly duty: Duty;
    readonly array: boolean;
    // What else the type is, or no text.
    readonly trait: string;
    fields: List<Member>;

    constructor(duty: Duty, array: boolean, trait: string) {
        this.duty = duty;
        this.trait = trait;
        this.array = array;
        this.fields = createList<Member>();
    }
}

export class Types {
    shapes: List<Shape>;
    // For each instance what its signature says. The rows of a body are those of instance `own`.
    promises: List<List<OriginPromise>>;

    constructor() {
        this.shapes = createList<Shape>();
        this.promises = createList<List<OriginPromise>>();
    }
}

export function createTypes(): Types { return new Types(); }

function modeOf(content: string): PassingMode {
    if (content === "read") return readPassing;
    return content === "mut" ? mutablePassing : ownedPassing;
}

export function addPromise(types: mut<Types>, instance: uint32, result: uint32 | null, input: uint32, source: uint32 | null, access: string): void {
    while (rowCount(types.promises) <= instance) appendRow(types.promises, createList<OriginPromise>());
    let rows: mut<List<OriginPromise>> = editRow(types.promises, instance);
    appendRow(rows, new OriginPromise(result, input, source, modeOf(access)));
}

export function addType(types: mut<Types>, duty: string, array: boolean, trait: string): void {
    const known = duty === "nothing" ? dutyNothing : duty === "plain" ? dutyPlain : duty === "release" ? dutyRelease : dutyFinish;
    appendRow(types.shapes, new Shape(known, array, trait));
}

export function addField(types: mut<Types>, type: uint32, content: string): void {
    const last = rowCount(types.shapes) - 1;
    let shape: mut<Shape> = editRow(types.shapes, last);
    appendRow(shape.fields, new Member(typeAt(type), modeOf(content)));
}

// The loans of a type with the fields on the way. A path ends at an array.
class Way {
    readonly access: PassingMode;
    readonly cleanup: boolean;
    steps: IdList<Member>;

    constructor(access: PassingMode, cleanup: boolean, steps: IdList<Member>) {
        this.access = access;
        this.cleanup = cleanup;
        this.steps = new IdList<Member>();
        for (let position: uint32 = 0; position < steps.count(); position += 1) this.steps.append(steps.at(position));
    }
}

function ways(types: Types, type: TypeId, steps: mut<IdList<Member>>, cleanup: boolean, found: mut<List<Way>>): void {
    const shape: borrow<Shape> = rowAt(types.shapes, type.position);
    const hook = cleanup || shape.duty.same(dutyRelease);
    if (shape.trait === "guard") {
        appendRow(found, new Way(readPassing, true, steps));
        return;
    }
    for (let position: uint32 = 0; position < rowCount(shape.fields); position += 1) {
        const member = rowAt(shape.fields, position);
        if (shape.array) {
            let inside = createList<Way>();
            if (member.content.owned()) ways(types, member.type, steps, hook, inside);
            const mode = member.content.owned() ? ownedPassing : member.content;
            if (!member.content.owned() || rowCount(inside) !== 0) appendRow(found, new Way(mode, hook, steps));
            return;
        }
        steps.append(new Id<Member>(position));
        if (member.content.owned()) ways(types, member.type, steps, hook, found);
        else appendRow(found, new Way(member.content, hook, steps));
        steps.pop();
    }
}

function waysOf(types: Types, type: TypeId): List<Way> {
    let found = createList<Way>();
    let steps = new IdList<Member>();
    ways(types, type, steps, false, found);
    return move(found);
}

function typeAt(position: uint32): TypeId { return new Id<TypeRow>(position); }
function at(node: uint32): Origin { return new Origin(new Id<Node>(node), roleWritten); }
function slotAt(position: uint32): SlotId { return new Id<Slot>(position); }

// Constant 1 is true, every other constant is false.
class Answers implements Evidence, SourceIndex {
    private readonly unit: UnitSource;
    private readonly types: borrow<Types, types>;
    private readonly ending: boolean;
    private readonly releasing: boolean;
    private readonly waiting: boolean;

    // Positions are only numbers here, but a location has to be inside the text.
    constructor(text: string, types: Types, role: string) {
        this.types = types;
        this.ending = role === "finish";
        this.releasing = role === "drop";
        this.waiting = role === "suspend";
        const paths = new SourcePaths("a.ts", "a.ts");
        this.unit = new UnitSource(new Id<ModuleKey>(0), new ModuleKey("app", "a"), paths, new SourceText(text, 2 * names), null);
    }

    span(origin: Origin): Span {
        const node = origin.node.position;
        const position = origin.role.same(roleClosing) ? closings + node : node;
        return new Span(this.unit.key(), position, position);
    }

    // The length says which one it was.
    filled(origin: Origin): Span { return this.span(origin); }
    place(origin: Origin): Span { return this.span(origin); }
    root(origin: Origin): Span { return this.wide(origin, 1); }
    member(origin: Origin, depth: uint32): Span { return this.wide(origin, 2 + depth); }

    method(origin: Origin): Span | null { return origin.role.same(roleReceiver) ? this.wide(origin, 4) : null; }
    declaration(name: Origin): Span { return this.wide(name, 3); }

    private wide(origin: Origin, length: uint32): Span {
        const start = this.span(origin).start();
        return new Span(this.unit.key(), start, start + length);
    }

    private shape(type: TypeId): borrow<Shape, this> { return rowAt(this.types.shapes, type.position); }
    terminal(): boolean { return this.ending; }
    hook(): boolean { return this.releasing; }
    routine(): Span { return this.span(at(routines)); }
    replaces(target: Target, input: uint32): boolean { return true; }
    keeps(target: Target, input: uint32): boolean { return false; }
    form(): BodyForm { return this.waiting ? sequenceForm : ordinaryForm; }
    settles(type: TypeId): boolean { return true; }
    // Even external operations can fail, and those from ten on are tied to their thread.
    mayFail(external: ExternalId): boolean { return external.position % 2 === 0; }
    independent(external: ExternalId): boolean { return external.position < 10; }
    supplied(constant: ConstantId): InstanceId | ExternalId | null { return null; }
    // The class of a ticket that is `kept` has to be finished, but the storage around it does not.
    obliged(type: TypeId): Span | null {
        const shape: borrow<Shape> = this.shape(type);
        return shape.duty.same(dutyFinish) || shape.trait === "kept" ? this.span(at(routines)) : null;
    }
    stores(target: Target): boolean { return is<BuiltInTarget>(target) && target.operation.effect.stores; }
    unreliable(type: TypeId): boolean { return this.shape(type).trait === "unreliable" || this.conceals(type); }
    conceals(type: TypeId): boolean { return this.shape(type).trait === "conceals"; }
    hooks(type: TypeId): IdList<InstanceKey> { return new IdList<InstanceKey>(); }
    guard(type: TypeId): boolean { return this.shape(type).trait === "guard"; }
    sendable(type: TypeId): boolean { return this.shape(type).trait !== "tied" && this.shape(type).trait !== "conceals"; }
    reliances(type: TypeId): IdList<InstanceKey> { return new IdList<InstanceKey>(); }
    duty(type: TypeId): Duty { return this.shape(type).duty; }

    element(type: TypeId): TypeId | null { return null; }
    partial(type: TypeId): boolean { return false; }
    armCount(type: TypeId): uint32 { return 0; }
    arm(type: TypeId, position: uint32): TypeId { return type; }
    fieldCount(type: TypeId): uint32 {
        const shape: borrow<Shape> = this.shape(type);
        return shape.array ? 0 : rowCount(shape.fields);
    }

    loanCount(type: TypeId): uint32 {
        const found = waysOf(this.types, type);
        return rowCount(found);
    }

    loan(type: TypeId, position: uint32): LoanPosition {
        const found = waysOf(this.types, type);
        const way: borrow<Way> = rowAt(found, position);
        return new LoanPosition(way.access, way.cleanup, way.steps.count());
    }

    loanField(type: TypeId, position: uint32, depth: uint32): uint32 {
        const found = waysOf(this.types, type);
        const way: borrow<Way> = rowAt(found, position);
        return way.steps.at(depth).position;
    }

    private rows(instance: uint32): uint32 {
        return instance < rowCount(this.types.promises) ? rowCount(rowAt(this.types.promises, instance)) : 0;
    }

    promiseCount(target: Target | null, callee: TypeId | null): uint32 {
        if (is<BuiltInTarget>(target)) return target.operation.same(builtLock) ? 1 : 0;
        return is<Id<InstanceKey>>(target) ? this.rows(target.position) : 0;
    }

    promise(target: Target | null, callee: TypeId | null, position: uint32): OriginPromise {
        if (is<BuiltInTarget>(target)) return new OriginPromise(0, 0, null, readPassing);
        if (!is<Id<InstanceKey>>(target)) throw new Error("No promises");
        return rowAt(rowAt(this.types.promises, target.position), position);
    }

    ownPromiseCount(): uint32 { return this.rows(own); }
    ownPromise(position: uint32): OriginPromise { return rowAt(rowAt(this.types.promises, own), position); }
    reference(type: TypeId): boolean { return false; }
    inputCount(type: TypeId): uint32 { return 0; }
    input(type: TypeId, position: uint32): Input { throw new Error("The type is not a function"); }
    parameter(body: BodyId | ExternalId, position: uint32): Span { return this.span(at(names + position)); }
    returns(target: Target, callee: TypeId | null): boolean { return true; }
    index(constant: ConstantId): uint32 | null { return constant.position; }

    field(type: TypeId, position: uint32): Field {
        const origin = at(fields + 20 * type.position + position);
        const member = rowAt(this.shape(type).fields, position);
        return new Field(origin, "f", member.type, member.content, false);
    }
    singleUseRoot(): boolean { return false; }

    truth(constant: ConstantId): boolean | null { return constant.position === yes; }
    location(span: Span): Location { return new Location(span, this.unit, new Position(1, 1)); }
}

export class Draft {
    builder: Builder;
    blocks: Arena<Block>;
    current: IdList<OperationRow>;
    taken: IdList<Taken>;
    captures: IdList<Capture>;
    result: Result | null;
    // The place that the next operation uses.
    root: SlotId;
    steps: IdList<Step>;
    type: TypeId;

    constructor() {
        this.builder = new Builder();
        this.blocks = new Arena<Block>();
        this.current = new IdList<OperationRow>();
        this.taken = new IdList<Taken>();
        this.captures = new IdList<Capture>();
        this.result = null;
        this.root = slotAt(0);
        this.steps = new IdList<Step>();
        this.type = typeAt(0);
    }

    name(): SlotName {
        const count = this.builder.rows.slots.count();
        return new SlotName("x", at(names + count));
    }

    add(this: mut<Draft>, operation: Operation): void {
        const node = this.builder.rows.operations.count();
        this.builder.rows.operations.add(new OperationRow(at(node), operation));
    }

    receiver(this: mut<Draft>, operation: Operation): void {
        const node = new Id<Node>(this.builder.rows.operations.count());
        this.builder.rows.operations.add(new OperationRow(new Origin(node, roleReceiver), operation));
    }
}

export function createDraft(): Draft { return new Draft(); }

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
    draft.builder.local(typeAt(type), modeOf(content), name, new Id<ScopeMark>(scope));
}

export function temporary(draft: mut<Draft>, type: uint32, scope: uint32): void {
    draft.builder.temporary(typeAt(type), new Id<ScopeMark>(scope));
}

// What a loop keeps from round to round.
export function kept(draft: mut<Draft>, type: uint32, scope: uint32, content: string): void {
    draft.builder.kept(typeAt(type), modeOf(content), new Id<ScopeMark>(scope));
}

export function loan(draft: mut<Draft>, type: uint32, scope: uint32, content: string): void {
    draft.builder.loan(typeAt(type), modeOf(content), new Id<ScopeMark>(scope));
}

// The slot of a handler has a name, and the one of a finalizer has none.
export function error(draft: mut<Draft>, type: uint32, scope: uint32, named: boolean): void {
    let name: SlotName | null = null;
    if (named) name = draft.name();
    draft.builder.rows.slots.add(new Slot(localSlot, typeAt(type), ownedPassing, name, new Id<ScopeMark>(scope)));
}

export function scope(draft: mut<Draft>): uint32 { return draft.builder.scope().position; }
export function loop(draft: mut<Draft>): uint32 { return draft.builder.loop().position; }

function place(draft: mut<Draft>, slot: uint32): Operand { return draft.builder.place(slotAt(slot)); }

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
    draft.steps.append(draft.builder.rows.steps.add(new ElementStep(at, type)));
    draft.type = type;
}

export function stepTarget(draft: mut<Draft>): void {
    draft.steps.append(draft.builder.rows.steps.add(new TargetStep(draft.type)));
}

function current(draft: mut<Draft>): PlaceId {
    const steps = draft.builder.rows.pool.run(draft.steps);
    draft.steps.clear();
    return draft.builder.rows.places.add(new Place(draft.root, steps, draft.type));
}

export function copy(draft: mut<Draft>, result: uint32): void {
    const from = current(draft);
    draft.add(new Copy(slotAt(result), from, false));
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
export function unpin(draft: mut<Draft>, slot: uint32): void { draft.add(new Unpin(slotAt(slot))); }

// The receiver of a method, for reading or for change.
export function receives(draft: mut<Draft>, result: uint32, content: string): void {
    const from = current(draft);
    const view = draft.builder.rows.places.at(from).type;
    draft.receiver(new Borrow(slotAt(result), from, modeOf(content), view));
}

export function write(draft: mut<Draft>, value: uint32): void {
    const to = current(draft);
    draft.add(new Write(to, slotAt(value)));
}

export function setConstant(draft: mut<Draft>, constant: uint32): void {
    const to = current(draft);
    draft.add(new Write(to, new Id<Constant>(constant)));
}

export function begin(draft: mut<Draft>, object: uint32): void {
    const type = draft.builder.rows.slots.at(slotAt(object)).type;
    draft.add(new Begin(slotAt(object), type));
}

export function complete(draft: mut<Draft>, object: uint32): void { draft.add(new Complete(slotAt(object))); }

export function sum(draft: mut<Draft>, result: uint32, left: uint32, right: uint32, checked: boolean): void {
    const first = place(draft, left);
    const second = place(draft, right);
    const operation = new NumericOperation(opAdd, domainInt32, checked ? modeChecked : modeWrapping);
    draft.add(new Arithmetic(slotAt(result), operation, first, second, checked));
}

export function tests(draft: mut<Draft>, result: uint32): void {
    const from = current(draft);
    draft.add(new Test(slotAt(result), from, new Run<TypeRow>(0, 0)));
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

export function callBuiltIn(draft: mut<Draft>, result: uint32, lock: boolean): void {
    const type = draft.builder.rows.slots.at(slotAt(result)).type;
    call(draft, slotAt(result), new BuiltInTarget(lock ? builtLock : builtShared, type));
}

export function starts(draft: mut<Draft>): void { draft.add(new Start()); }
export function yields(draft: mut<Draft>, value: uint32): void { draft.add(new Yield(slotAt(value))); }
export function awaits(draft: mut<Draft>, result: uint32 | null, task: uint32): void {
    draft.add(new Await(result === null ? null : slotAt(result), slotAt(task)));
}

// `known` is the number of a closure that the value is known to be.
export function callValue(draft: mut<Draft>, result: uint32 | null, callee: uint32, known: uint32 | null): void {
    const body = known === null ? null : new Id<ClosureKey>(known);
    call(draft, result === null ? null : slotAt(result), new ValueTarget(slotAt(callee), body));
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
    draft.add(new ClosureBuild(slotAt(result), new Id<ClosureKey>(closure), captures));
}

function blockAt(draft: Draft, position: uint32): Block { return draft.blocks.at(new Id<Block>(position)); }

export function operations(draft: Draft): uint32 { return draft.builder.rows.operations.count(); }
export function append(draft: mut<Draft>, operation: uint32): void { draft.current.append(new Id<OperationRow>(operation)); }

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
    draft.add(new Advance(slotAt(item), slotAt(sequence), last, waits));
}

// Blocks and slots are one more than their number, or zero.
export function protect(draft: mut<Draft>, body: uint32, error: uint32, handler: uint32, pending: uint32, finalizer: uint32): void {
    let first: Handler | null = null;
    if (handler !== 0) first = new Handler(slotAt(error - 1), blockAt(draft, handler - 1));
    let second: Finalizer | null = null;
    if (finalizer !== 0) second = new Finalizer(slotAt(pending - 1), blockAt(draft, finalizer - 1));
    const inside = blockAt(draft, body);
    draft.add(new Protect(inside, first, second));
}

export function leaveReturn(draft: mut<Draft>, value: uint32 | null): void {
    const exit = new ReturnExit(value === null ? null : slotAt(value));
    draft.add(new Leave(exit));
}
export function leaveBreak(draft: mut<Draft>, mark: uint32): void { draft.add(new Leave(new BreakExit(new Id<LoopMark>(mark)))); }
export function leaveContinue(draft: mut<Draft>, mark: uint32): void { draft.add(new Leave(new ContinueExit(new Id<LoopMark>(mark)))); }
export function leaveThrow(draft: mut<Draft>, error: uint32): void { draft.add(new Leave(new ThrowExit(slotAt(error)))); }

export function finish(draft: owned<Draft>, root: uint32): Body {
    const row = blockAt(draft, root);
    const spare = new Builder();
    const builder = move(draft.builder);
    draft.builder = move(spare);
    return move(builder).finish(row, draft.result);
}

function createReports(work: uint32): Reports {
    const most: uint32 = 0xffff_ffff;
    const limits = new ProjectLimits(new SourceLimits(most, most, most, most), new AnalysisLimits(128, work, most),
        new EvaluationLimits(most, most, most));
    return new Reports(limits, new Counter(budgetWork, work));
}

// Effects.
export function createSummaries(instances: uint32): Summaries { return new Summaries(instances); }
export function declare(summaries: mut<Summaries>, completes: boolean, contained: boolean): void { summaries.declare(completes, contained); }

export function scanBody(summaries: mut<Summaries>, instance: uint32, body: Body, types: Types): boolean {
    let reports = createReports(0xffff_ffff);
    return scan(summaries, new Id<InstanceKey>(instance), body, new Answers("", types, ""), reports);
}

export function solveAll(summaries: owned<Summaries>): Effects { return solve(move(summaries)); }
export function instanceFails(effects: Effects, instance: uint32): boolean { return effects.fails(new Id<InstanceKey>(instance)); }

// The result of one body.
export class Answer {
    readonly verified: Verified | null;
    readonly findings: Diagnostics | null;
    readonly stopped: boolean;

    constructor(verified: owned<Verified | null>, findings: owned<Diagnostics | null>, stopped: boolean) {
        this.verified = move(verified);
        this.findings = move(findings);
        this.stopped = stopped;
    }
}

export function check(body: owned<Body>, effects: Effects, types: Types, role: string, work: uint32, text: string): Answer {
    let reports = createReports(work);
    let demands = new Demands();
    let threads = new Threads();
    let handover = new Handover(instanceOwner(new Id<InstanceKey>(0)), demands, threads, null);
    const verified = verify(move(body), effects, new Answers(text, types, role), handover, reports);
    const whole = demands.solve(reports) && threads.solve(reports);
    const stopped = reports.stopped();
    const findings = stopped || !reports.hasErrors() ? null : reports.rejection(new Answers(text, types, role));
    if (!whole) return new Answer(null, move(findings), stopped);
    return new Answer(move(verified), move(findings), stopped);
}

// Several bodies that call each other.
export class Group {
    reports: Reports;
    demands: Demands;
    threads: Threads;

    constructor() {
        this.reports = createReports(0xffff_ffff);
        this.demands = new Demands();
        this.threads = new Threads();
    }
}

export function createGroup(): Group { return new Group(); }

// The body of an instance, or of a closure.
export function include(group: mut<Group>, body: owned<Body>, id: BodyId, effects: Effects, evidence: Answers): void {
    let handover = new Handover(ownerOf(id), group.demands, group.threads, null);
    const verified = verify(move(body), effects, evidence, handover, group.reports);
}

export function instanceAt(position: uint32): BodyId { return new Id<InstanceKey>(position); }
export function closureAt(position: uint32): BodyId { return new Id<ClosureKey>(position); }

export function answersFor(text: string, types: Types, role: string): origins<Answers, types> { return new Answers(text, types, role); }

export function close(group: owned<Group>, evidence: Answers): Answer {
    if (group.demands.solve(group.reports)) group.threads.solve(group.reports);
    const findings = group.reports.hasErrors() ? group.reports.rejection(evidence) : null;
    return new Answer(null, move(findings), false);
}

export function accepted(answer: Answer): boolean { return answer.verified !== null; }
export function stopped(answer: Answer): boolean { return answer.stopped; }
export function findings(answer: Answer): uint32 { return answer.findings === null ? 0 : rowCount(answer.findings.rows); }

export function foundAt(answer: Answer, position: uint32): uint32 {
    if (answer.findings === null) throw new Error("No findings");
    return rowAt(answer.findings.rows, position).primary.span.start();
}

export function foundLength(answer: Answer, position: uint32): uint32 {
    if (answer.findings === null) throw new Error("No findings");
    const span = rowAt(answer.findings.rows, position).primary.span;
    return span.end() - span.start();
}

export function declaredLength(answer: Answer, position: uint32): uint32 {
    if (answer.findings === null) throw new Error("No findings");
    const related: borrow<List<Location>> = rowAt(answer.findings.rows, position).related;
    if (rowCount(related) === 0) return 0;
    const span = rowAt(related, 0).span;
    return span.end() - span.start();
}

export function codeAt(answer: Answer, position: uint32): string {
    if (answer.findings === null) throw new Error("No findings");
    return diagnosticCode(rowAt(answer.findings.rows, position).detail).name;
}

export function declaredAt(answer: Answer, position: uint32): uint32 {
    if (answer.findings === null) throw new Error("No findings");
    const related: borrow<List<Location>> = rowAt(answer.findings.rows, position).related;
    return rowCount(related) === 0 ? 0xffff_ffff : rowAt(related, 0).span.start();
}

function facts(answer: Answer): borrow<Facts, answer> {
    if (answer.verified === null) throw new Error("Not verified");
    return answer.verified.facts;
}

function factsAt(answer: Answer, operation: uint32): OperationFacts {
    return facts(answer).operations.at(new Id<OperationRow>(operation));
}

export function fails(answer: Answer, operation: uint32): boolean { return factsAt(answer, operation).fails; }
export function completes(answer: Answer, operation: uint32): boolean { return factsAt(answer, operation).completes; }
export function exits(answer: Answer, scope: uint32): uint32 { return facts(answer).scopes.at(new Id<ScopeMark>(scope)).count; }

function exitAt(answer: Answer, scope: uint32, position: uint32): ScopeExit {
    const run = facts(answer).scopes.at(new Id<ScopeMark>(scope));
    return facts(answer).exits.at(facts(answer).pool.at(run, position));
}

export function exitOperation(answer: Answer, scope: uint32, position: uint32): uint32 {
    return exitAt(answer, scope, position).edge.operation.position;
}

export function exitWay(answer: Answer, scope: uint32, position: uint32): string {
    return exitAt(answer, scope, position).edge.way.label;
}

// The steps of a list of releases.
export class Steps {
    readonly steps: IdList<ReleaseStep>;

    constructor(steps: owned<IdList<ReleaseStep>>) { this.steps = move(steps); }
}

function stepsOf(answer: Answer, list: ReleaseListId | null): Steps {
    let steps = new IdList<ReleaseStep>();
    let next = list;
    while (next !== null) {
        const row = facts(answer).lists.at(next);
        steps.append(row.step);
        next = row.rest;
    }
    return new Steps(move(steps));
}

export function exitSteps(answer: Answer, scope: uint32, position: uint32): Steps { return stepsOf(answer, exitAt(answer, scope, position).releases); }
export function previousSteps(answer: Answer, operation: uint32): Steps { return stepsOf(answer, factsAt(answer, operation).previous); }
// What waits for the finalizer of a protected region. The slot is one more than its number, or zero.
export function waitCount(answer: Answer, protect: uint32): uint32 { return factsAt(answer, protect).continuations.count; }
function waitAt(answer: Answer, protect: uint32, position: uint32): Continuation {
    return facts(answer).continuations.at(facts(answer).pool.at(factsAt(answer, protect).continuations, position));
}
export function waitOperation(answer: Answer, protect: uint32, position: uint32): uint32 { return waitAt(answer, protect, position).edge.operation.position; }
export function waitWay(answer: Answer, protect: uint32, position: uint32): string { return waitAt(answer, protect, position).edge.way.label; }
export function waitSlot(answer: Answer, protect: uint32, position: uint32): uint32 {
    const slot = waitAt(answer, protect, position).value;
    return slot === null ? 0 : slot.position + 1;
}
// What lives across a suspension.
export function liveCount(answer: Answer, operation: uint32): uint32 { return factsAt(answer, operation).live.count; }
function liveAt(answer: Answer, operation: uint32, position: uint32): LivePlace {
    return facts(answer).live.at(facts(answer).pool.at(factsAt(answer, operation).live, position));
}
export function liveOwner(answer: Answer, operation: uint32, position: uint32): boolean { return liveAt(answer, operation, position).owner; }
export function liveSlot(answer: Answer, operation: uint32, position: uint32): uint32 {
    if (answer.verified === null) throw new Error("Not verified");
    const root = answer.verified.body.rows.places.at(liveAt(answer, operation, position).place).root;
    if (!is<Id<Slot>>(root)) throw new Error("Not a slot");
    return root.position;
}
export function stepCount(steps: Steps): uint32 { return steps.steps.count(); }

function releaseStep(answer: Answer, steps: Steps, position: uint32): ReleaseStep {
    return facts(answer).releases.at(steps.steps.at(position));
}

function either(answer: Answer, steps: Steps, position: uint32): Either {
    const row = releaseStep(answer, steps, position);
    if (!is<Either>(row)) throw new Error("Not a choice");
    return row;
}

function release(answer: Answer, steps: Steps, position: uint32): Release {
    const row = releaseStep(answer, steps, position);
    if (!is<Release>(row)) throw new Error("Not a release");
    return row;
}

export function isEither(answer: Answer, steps: Steps, position: uint32): boolean { return is<Either>(releaseStep(answer, steps, position)); }
export function firstSteps(answer: Answer, steps: Steps, position: uint32): Steps { return stepsOf(answer, either(answer, steps, position).first); }
export function secondSteps(answer: Answer, steps: Steps, position: uint32): Steps { return stepsOf(answer, either(answer, steps, position).second); }
export function isPlain(answer: Answer, steps: Steps, position: uint32): boolean { return release(answer, steps, position).plain; }

// Null for a release without a condition.
export function stepFlag(answer: Answer, steps: Steps, position: uint32): uint32 | null {
    if (isEither(answer, steps, position)) return either(answer, steps, position).flag.position;
    const when = release(answer, steps, position).when;
    return is<ByFlag>(when) ? when.flag.position : null;
}

function released(answer: Answer, steps: Steps, position: uint32): Place {
    if (answer.verified === null) throw new Error("Not verified");
    return answer.verified.body.rows.places.at(release(answer, steps, position).place);
}

export function releasedSlot(answer: Answer, steps: Steps, position: uint32): uint32 {
    const root = released(answer, steps, position).root;
    if (!is<Id<Slot>>(root)) throw new Error("Not a slot");
    return root.position;
}

export function releasedDepth(answer: Answer, steps: Steps, position: uint32): uint32 { return released(answer, steps, position).steps.count; }

export function releasedField(answer: Answer, steps: Steps, position: uint32, depth: uint32): uint32 {
    const place = released(answer, steps, position);
    if (answer.verified === null) throw new Error("Not verified");
    const step = answer.verified.body.rows.steps.at(answer.verified.body.rows.pool.at(place.steps, depth));
    if (!is<FieldStep>(step)) throw new Error("Not a field");
    return step.position;
}

export function flags(answer: Answer): uint32 { return facts(answer).flags.count(); }
function flagAt(answer: Answer, flag: uint32): Flag { return facts(answer).flags.at(new Id<Flag>(flag)); }
export function flagScope(answer: Answer, flag: uint32): uint32 { return flagAt(answer, flag).scope.position; }
export function flagStart(answer: Answer, flag: uint32): boolean { return flagAt(answer, flag).start; }

function changesOf(answer: Answer, flag: uint32, set: boolean): Run<FlagChange> {
    const row = flagAt(answer, flag);
    return set ? row.set : row.clear;
}

function changeAt(answer: Answer, flag: uint32, set: boolean, position: uint32): FlagChange {
    return facts(answer).changes.at(facts(answer).pool.at(changesOf(answer, flag, set), position));
}

export function changeCount(answer: Answer, flag: uint32, set: boolean): uint32 { return changesOf(answer, flag, set).count; }

export function changeOperation(answer: Answer, flag: uint32, set: boolean, position: uint32): uint32 {
    return changeAt(answer, flag, set, position).edge.operation.position;
}

export function changeWay(answer: Answer, flag: uint32, set: boolean, position: uint32): string {
    return changeAt(answer, flag, set, position).edge.way.label;
}

export function changeUnless(answer: Answer, flag: uint32, set: boolean, position: uint32): uint32 | null {
    const unless = changeAt(answer, flag, set, position).unless;
    return unless === null ? null : unless.position;
}
