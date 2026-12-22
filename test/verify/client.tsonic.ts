import { Id } from "../../src/base/id.js";
import { Arena } from "../../src/base/arena.js";
import { IdList } from "../../src/base/id-list.js";
import type { Block } from "../../src/core/block.js";
import type { Body } from "../../src/core/body.js";
import { Builder } from "../../src/core/builder.js";
import { Begin, Complete } from "../../src/core/build.js";
import { Call, type Target, ValueTarget } from "../../src/core/call.js";
import { Arithmetic } from "../../src/core/compute.js";
import type { Constant, ConstantId } from "../../src/core/constant.js";
import { BreakExit, Choose, ContinueExit, Leave, Loop, returnExit, Scope, ThrowExit } from "../../src/core/control.js";
import type { InstanceKey } from "../../src/core/key.js";
import { Field } from "../../src/core/layout.js";
import type { LoopMark, ScopeMark } from "../../src/core/marks.js";
import { type Operation, OperationRow } from "../../src/core/operation.js";
import { Origin, roleClosing, roleWritten } from "../../src/core/origin.js";
import { FieldStep, type Operand, Place, type PlaceId, type Step, type Taken } from "../../src/core/place.js";
import { ByFlag, Either, type Flag, type FlagChange, Release, type ReleaseStep, type ScopeExit } from "../../src/core/release.js";
import type { Run } from "../../src/core/run.js";
import { type Slot, type SlotId, SlotName } from "../../src/core/slot.js";
import { Borrow, Copy, Move, Write } from "../../src/core/transfer.js";
import type { Facts, OperationFacts, Verified } from "../../src/core/verified.js";
import { Counter } from "../../src/diagnostics/counter.js";
import type { Diagnostics } from "../../src/diagnostics/diagnostics.js";
import { diagnosticCode } from "../../src/diagnostics/detail.js";
import { budgetWork } from "../../src/diagnostics/dimensions.js";
import { Location, type SourceIndex } from "../../src/diagnostics/location.js";
import { Reports } from "../../src/diagnostics/reports.js";
import { domainInt32 } from "../../src/names/standard.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../src/platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../src/platform/list.js";
import { SourceText } from "../../src/platform/text.js";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "../../src/source/limits.js";
import { Position } from "../../src/source/position.js";
import { ModuleKey, SourcePaths, UnitSource } from "../../src/source/project.js";
import { Span } from "../../src/source/span.js";
import type { Node } from "../../src/syntax/node.js";
import { opAdd } from "../../src/syntax/operators.js";
import { modeChecked, modeWrapping, NumericOperation } from "../../src/types/operators.js";
import { ownedPassing, readPassing, type TypeId, type TypeRow } from "../../src/types/type-rows.js";
import { type Effects, solve, Summaries } from "../../src/verify/effects.js";
import { type Duty, dutyFinish, dutyNothing, dutyPlain, dutyRelease, type Evidence } from "../../src/verify/evidence.js";
import { scan } from "../../src/verify/scan.js";
import { verify } from "../../src/verify/verify.js";

// Bodies from plain numbers. The operation in row n has node n. The closing brace of a scope is at closings + n, the name
// of slot n at names + n, and field f of type t at fields + 20 * t + f.
const closings: uint32 = 5000;
const names: uint32 = 10000;
const fields: uint32 = 15000;
const yes: uint32 = 1;

class Shape {
    readonly duty: Duty;
    fields: IdList<TypeRow>;

    constructor(duty: Duty) {
        this.duty = duty;
        this.fields = new IdList<TypeRow>();
    }
}

export class Types {
    shapes: List<Shape>;

    constructor() { this.shapes = createList<Shape>(); }
}

export function createTypes(): Types { return new Types(); }

export function addType(types: mut<Types>, duty: string): void {
    const known = duty === "nothing" ? dutyNothing : duty === "plain" ? dutyPlain : duty === "release" ? dutyRelease : dutyFinish;
    appendRow(types.shapes, new Shape(known));
}

export function addField(types: mut<Types>, type: uint32): void {
    const last = rowCount(types.shapes) - 1;
    let shape: mut<Shape> = editRow(types.shapes, last);
    shape.fields.append(typeAt(type));
}

function typeAt(position: uint32): TypeId { return new Id<TypeRow>(position); }
function at(node: uint32): Origin { return new Origin(new Id<Node>(node), roleWritten); }
function slotAt(position: uint32): SlotId { return new Id<Slot>(position); }

// Constant 1 is true, every other constant is false.
class Answers implements Evidence, SourceIndex {
    private readonly unit: UnitSource;
    private readonly types: borrow<Types, types>;
    private readonly ending: boolean;

    // Positions are only numbers here, but a location has to be inside the text.
    constructor(text: string, types: Types, ending: boolean) {
        this.types = types;
        this.ending = ending;
        const paths = new SourcePaths("a.ts", "a.ts");
        this.unit = new UnitSource(new Id<ModuleKey>(0), new ModuleKey("app", "a"), paths, new SourceText(text, 2 * names), null);
    }

    span(origin: Origin): Span {
        const node = origin.node.position;
        const position = origin.role.same(roleClosing) ? closings + node : node;
        return new Span(this.unit.key(), position, position);
    }

    // The length says which one it was.
    root(origin: Origin): Span { return this.wide(origin, 1); }
    member(origin: Origin, depth: uint32): Span { return this.wide(origin, 2 + depth); }

    declaration(name: Origin): Span { return this.wide(name, 3); }

    private wide(origin: Origin, length: uint32): Span {
        const start = this.span(origin).start();
        return new Span(this.unit.key(), start, start + length);
    }

    private shape(type: TypeId): borrow<Shape, this> { return rowAt(this.types.shapes, type.position); }
    terminal(): boolean { return this.ending; }
    duty(type: TypeId): Duty { return this.shape(type).duty; }
    fieldCount(type: TypeId): uint32 { return this.shape(type).fields.count(); }

    field(type: TypeId, position: uint32): Field {
        const origin = at(fields + 20 * type.position + position);
        return new Field(origin, "f", this.shape(type).fields.at(position), ownedPassing);
    }
    truth(constant: ConstantId): boolean { return constant.position === yes; }
    location(span: Span): Location { return new Location(span, this.unit, new Position(1, 1)); }
}

export class Draft {
    builder: Builder;
    blocks: Arena<Block>;
    current: IdList<OperationRow>;
    taken: IdList<Taken>;
    result: SlotId | null;
    // The place that the next operation uses.
    root: SlotId;
    steps: IdList<Step>;
    type: TypeId;

    constructor() {
        this.builder = new Builder();
        this.blocks = new Arena<Block>();
        this.current = new IdList<OperationRow>();
        this.taken = new IdList<Taken>();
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
}

export function createDraft(): Draft { return new Draft(); }

export function input(draft: mut<Draft>, type: uint32): void {
    const name = draft.name();
    draft.builder.input(typeAt(type), ownedPassing, name);
}

export function result(draft: mut<Draft>, type: uint32): void { draft.result = draft.builder.result(typeAt(type), ownedPassing); }

export function local(draft: mut<Draft>, type: uint32, scope: uint32): void {
    const name = draft.name();
    draft.builder.local(typeAt(type), ownedPassing, name, new Id<ScopeMark>(scope));
}

export function temporary(draft: mut<Draft>, type: uint32, scope: uint32): void {
    draft.builder.temporary(typeAt(type), new Id<ScopeMark>(scope));
}

export function loan(draft: mut<Draft>, type: uint32, scope: uint32): void {
    draft.builder.loan(typeAt(type), readPassing, new Id<ScopeMark>(scope));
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
    const type = rowAt(types.shapes, draft.type.position).fields.at(position);
    draft.steps.append(draft.builder.rows.steps.add(new FieldStep(position, type)));
    draft.type = type;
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

export function lend(draft: mut<Draft>, result: uint32): void {
    const from = current(draft);
    draft.add(new Borrow(slotAt(result), from, readPassing));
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
    draft.add(new Arithmetic(slotAt(result), operation, first, second));
}

export function pass(draft: mut<Draft>, slot: uint32): void {
    const row = draft.builder.rows.taken.add(slotAt(slot));
    draft.taken.append(row);
}

function call(draft: mut<Draft>, result: SlotId | null, target: Target): void {
    const inputs = draft.builder.rows.pool.run(draft.taken);
    draft.taken.clear();
    draft.add(new Call(result, target, inputs));
}

export function callInstance(draft: mut<Draft>, result: uint32 | null, instance: uint32): void {
    call(draft, result === null ? null : slotAt(result), new Id<InstanceKey>(instance));
}

export function callValue(draft: mut<Draft>, result: uint32 | null, callee: uint32): void {
    call(draft, result === null ? null : slotAt(result), new ValueTarget(slotAt(callee)));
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

export function leaveReturn(draft: mut<Draft>): void { draft.add(new Leave(returnExit)); }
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
export function createSummaries(): Summaries { return new Summaries(); }
export function declare(summaries: mut<Summaries>, completes: boolean): void { summaries.declare(completes); }

export function scanBody(summaries: mut<Summaries>, instance: uint32, body: Body, types: Types): boolean {
    let reports = createReports(0xffff_ffff);
    return scan(summaries, new Id<InstanceKey>(instance), body, new Answers("", types, false), reports);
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

export function check(body: owned<Body>, effects: Effects, types: Types, terminal: boolean, work: uint32, text: string): Answer {
    let reports = createReports(work);
    const verified = verify(move(body), effects, new Answers(text, types, terminal), reports);
    const stopped = reports.stopped();
    const findings = stopped || !reports.hasErrors() ? null : reports.rejection(new Answers(text, types, terminal));
    return new Answer(move(verified), move(findings), stopped);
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

// A list of releases is a run of steps.
export class Steps {
    readonly run: Run<ReleaseStep>;

    constructor(run: Run<ReleaseStep>) { this.run = run; }
}

export function exitSteps(answer: Answer, scope: uint32, position: uint32): Steps { return new Steps(exitAt(answer, scope, position).releases); }
export function previousSteps(answer: Answer, operation: uint32): Steps { return new Steps(factsAt(answer, operation).previous); }
export function stepCount(steps: Steps): uint32 { return steps.run.count; }
export function stepRun(steps: Steps): uint32 { return steps.run.first; }

function releaseStep(answer: Answer, steps: Steps, position: uint32): ReleaseStep {
    return facts(answer).releases.at(facts(answer).pool.at(steps.run, position));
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
export function firstSteps(answer: Answer, steps: Steps, position: uint32): Steps { return new Steps(either(answer, steps, position).first); }
export function secondSteps(answer: Answer, steps: Steps, position: uint32): Steps { return new Steps(either(answer, steps, position).second); }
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
