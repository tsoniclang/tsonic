import { Id } from "../../src/base/id.js";
import { Arena } from "../../src/base/arena.js";
import { IdList } from "../../src/base/id-list.js";
import type { Block } from "../../src/core/block.js";
import type { Body } from "../../src/core/body.js";
import { Builder } from "../../src/core/builder.js";
import { Call, type Target, ValueTarget } from "../../src/core/call.js";
import { Arithmetic } from "../../src/core/compute.js";
import type { Constant, ConstantId } from "../../src/core/constant.js";
import { BreakExit, Choose, ContinueExit, Leave, Loop, returnExit, Scope, ThrowExit } from "../../src/core/control.js";
import type { InstanceKey } from "../../src/core/key.js";
import type { LoopMark, ScopeMark } from "../../src/core/marks.js";
import { type Operation, OperationRow } from "../../src/core/operation.js";
import { Origin, roleWritten } from "../../src/core/origin.js";
import type { Operand, Taken } from "../../src/core/place.js";
import type { ScopeExit } from "../../src/core/release.js";
import { type Slot, type SlotId, SlotName } from "../../src/core/slot.js";
import { Copy, Write } from "../../src/core/transfer.js";
import type { Verified } from "../../src/core/verified.js";
import { Counter } from "../../src/diagnostics/counter.js";
import type { Diagnostics } from "../../src/diagnostics/diagnostics.js";
import { budgetWork } from "../../src/diagnostics/dimensions.js";
import { Location, type SourceIndex } from "../../src/diagnostics/location.js";
import { Reports } from "../../src/diagnostics/reports.js";
import { domainInt32 } from "../../src/names/standard.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../../src/platform/core.js";
import { rowAt, rowCount } from "../../src/platform/list.js";
import { SourceText } from "../../src/platform/text.js";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "../../src/source/limits.js";
import { Position } from "../../src/source/position.js";
import { ModuleKey, SourcePaths, UnitSource } from "../../src/source/project.js";
import { Span } from "../../src/source/span.js";
import type { Node } from "../../src/syntax/node.js";
import { opAdd } from "../../src/syntax/operators.js";
import { modeChecked, modeWrapping, NumericOperation } from "../../src/types/operators.js";
import { ownedPassing, type TypeId, type TypeRow } from "../../src/types/type-rows.js";
import { type Effects, solve, Summaries } from "../../src/verify/effects.js";
import type { Evidence } from "../../src/verify/evidence.js";
import { scan } from "../../src/verify/scan.js";
import { verify } from "../../src/verify/verify.js";

// Bodies from plain numbers. The operation in row n has node n, and the name of slot n has node names + n.
const names: uint32 = 10000;
const yes: uint32 = 1;

function type(): TypeId { return new Id<TypeRow>(0); }
function at(node: uint32): Origin { return new Origin(new Id<Node>(node), roleWritten); }
function slotAt(position: uint32): SlotId { return new Id<Slot>(position); }

// Constant 1 is true, every other constant is false.
class Answers implements Evidence, SourceIndex {
    private readonly unit: UnitSource;

    // Positions are only numbers here, but a location has to be inside the text.
    constructor(text: string) {
        const paths = new SourcePaths("a.ts", "a.ts");
        this.unit = new UnitSource(new Id<ModuleKey>(0), new ModuleKey("app", "a"), paths, new SourceText(text, 2 * names), null);
    }

    span(origin: Origin): Span { return new Span(this.unit.key(), origin.node.position, origin.node.position); }
    truth(constant: ConstantId): boolean { return constant.position === yes; }
    location(span: Span): Location { return new Location(span, this.unit, new Position(1, 1)); }
}

export class Draft {
    builder: Builder;
    blocks: Arena<Block>;
    current: IdList<OperationRow>;
    taken: IdList<Taken>;
    result: SlotId | null;

    constructor() {
        this.builder = new Builder();
        this.blocks = new Arena<Block>();
        this.current = new IdList<OperationRow>();
        this.taken = new IdList<Taken>();
        this.result = null;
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

export function input(draft: mut<Draft>): uint32 {
    const name = draft.name();
    return draft.builder.input(type(), ownedPassing, name).position;
}

export function result(draft: mut<Draft>): uint32 {
    const slot = draft.builder.result(type(), ownedPassing);
    draft.result = slot;
    return slot.position;
}

export function local(draft: mut<Draft>, scope: uint32): uint32 {
    const name = draft.name();
    return draft.builder.local(type(), ownedPassing, name, new Id<ScopeMark>(scope)).position;
}

export function temporary(draft: mut<Draft>, scope: uint32): uint32 {
    return draft.builder.temporary(type(), new Id<ScopeMark>(scope)).position;
}

export function scope(draft: mut<Draft>): uint32 { return draft.builder.scope().position; }
export function loop(draft: mut<Draft>): uint32 { return draft.builder.loop().position; }

function place(draft: mut<Draft>, slot: uint32): Operand { return draft.builder.place(slotAt(slot)); }

export function copy(draft: mut<Draft>, result: uint32, source: uint32): void {
    const from = draft.builder.place(slotAt(source));
    draft.add(new Copy(slotAt(result), from, false));
}

export function write(draft: mut<Draft>, target: uint32, value: uint32): void {
    const to = draft.builder.place(slotAt(target));
    draft.add(new Write(to, slotAt(value)));
}

export function setConstant(draft: mut<Draft>, target: uint32, constant: uint32): void {
    const to = draft.builder.place(slotAt(target));
    draft.add(new Write(to, new Id<Constant>(constant)));
}

export function sum(draft: mut<Draft>, result: uint32, left: uint32, right: uint32, checked: boolean): void {
    const first = place(draft, left);
    const second = place(draft, right);
    const operation = new NumericOperation(opAdd, domainInt32, checked ? modeChecked : modeWrapping);
    draft.add(new Arithmetic(slotAt(result), operation, first, second));
}

export function take(draft: mut<Draft>, slot: uint32): void {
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

export function scanBody(summaries: mut<Summaries>, instance: uint32, body: Body): boolean {
    let reports = createReports(0xffff_ffff);
    return scan(summaries, new Id<InstanceKey>(instance), body, new Answers(""), reports);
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

export function check(body: owned<Body>, effects: Effects, work: uint32, text: string): Answer {
    let reports = createReports(work);
    const verified = verify(move(body), effects, new Answers(text), reports);
    const stopped = reports.stopped();
    const findings = stopped || !reports.hasErrors() ? null : reports.rejection(new Answers(text));
    return new Answer(move(verified), move(findings), stopped);
}

export function accepted(answer: Answer): boolean { return answer.verified !== null; }
export function stopped(answer: Answer): boolean { return answer.stopped; }
export function findings(answer: Answer): uint32 { return answer.findings === null ? 0 : rowCount(answer.findings.rows); }

export function foundAt(answer: Answer, position: uint32): uint32 {
    if (answer.findings === null) throw new Error("No findings");
    return rowAt(answer.findings.rows, position).primary.span.start();
}

export function declaredAt(answer: Answer, position: uint32): uint32 {
    if (answer.findings === null) throw new Error("No findings");
    return rowAt(rowAt(answer.findings.rows, position).related, 0).span.start() - names;
}

export function fails(answer: Answer, operation: uint32): boolean {
    if (answer.verified === null) throw new Error("Not verified");
    return answer.verified.facts.operations.at(new Id<OperationRow>(operation)).fails;
}

export function completes(answer: Answer, operation: uint32): boolean {
    if (answer.verified === null) throw new Error("Not verified");
    return answer.verified.facts.operations.at(new Id<OperationRow>(operation)).completes;
}

export function exits(answer: Answer, scope: uint32): uint32 {
    if (answer.verified === null) throw new Error("Not verified");
    return answer.verified.facts.scopes.at(new Id<ScopeMark>(scope)).count;
}

function exitAt(answer: Answer, scope: uint32, position: uint32): ScopeExit {
    if (answer.verified === null) throw new Error("Not verified");
    const run = answer.verified.facts.scopes.at(new Id<ScopeMark>(scope));
    return answer.verified.facts.exits.at(answer.verified.facts.pool.at(run, position));
}

export function exitOperation(answer: Answer, scope: uint32, position: uint32): uint32 {
    return exitAt(answer, scope, position).edge.operation.position;
}

export function exitWay(answer: Answer, scope: uint32, position: uint32): string {
    return exitAt(answer, scope, position).edge.way.label;
}
