import type { Plan } from "../slots/plan.js";
import { Edge, type EdgeWay, wayFailed, wayLeft, wayClosed, wayEnded, wayCompleted } from "@core/bodies/edge";
import { Empty, EnterBody, Possible, Replace, frameError, frameExhausted, frameRequest, frameValue, type FrameSignal, Shorten, type ScopeExit, type StartId, Suspend } from "@core/bodies/release";
import { Returning, Breaking, Continuing } from "@core/bodies/ways";
import type { OperationId } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import { rowAt, rowCount } from "@platform/list";
import type { Region } from "@program/targets/control/regions";
import type { Routine } from "../../tree/routine.js";
import { Cleanup, End, EndCondition, SelectCase, type Statement, Try, When } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import { binding, depart } from "../control/finalizer.js";
import { selectCases } from "../control/scope.js";
import { on } from "./flags.js";
import { release } from "./release.js";

function arrive(frame: Frame, id: StartId, routine: mut<Routine>): void {
    const plan: borrow<Plan> = frame.plan;
    const answer = plan.code.answer(id);
    if (!is<Possible>(answer)) return;
    const start = plan.code.start(id);
    const site = start.site;
    const waiting = start.waiting;
    if (waiting !== null) routine.statements.add(new When(binding(plan.code, waiting, start.closing)));
    on(plan, id, routine);
    selectCases(plan, id, routine, null);
    const route = plan.code.route(answer.route);
    if (is<Replace | Shorten>(site)) release(plan, is<Replace>(site) ? id : null, route.first, null, routine);
    const leaving = is<Edge>(site) && site.way.same(wayLeft) && is<Returning | Breaking | Continuing>(route.reason);
    depart(plan.code, answer.route, leaving, routine);
    if (waiting !== null) routine.statements.add(new End());
}

function delivered(signal: FrameSignal, way: EdgeWay): boolean {
    if (signal.same(frameValue) || signal.same(frameRequest)) return way.same(wayCompleted);
    if (signal.same(frameError)) return way.same(wayFailed);
    if (signal.same(frameExhausted)) return way.same(wayEnded);
    throw new Error("Unknown frame delivery");
}

// The immediate result and the resumed result enter the very same start.
// A synchronous Advance has ordinary edges and no frame.
export function edge(frame: Frame, id: OperationId, way: EdgeWay, routine: mut<Routine>): void {
    const starts = frame.plan.code.starts(id);
    let suspended = false;
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const at = frame.plan.code.at(starts, i);
        const start = frame.plan.code.start(at);
        if (!is<Suspend>(start.site) || !is<Possible>(frame.plan.code.answer(at))) continue;
        suspended = true;
        const pause = frame.plan.code.frame(at);
        if (way.same(wayClosed)) arrive(frame, pause.close, routine);
        else for (let j: uint32 = 0; j < pause.deliveries.count; j += 1) {
            const item = frame.plan.code.delivery(frame.plan.code.at(pause.deliveries, j));
            if (delivered(item.kind, way)) arrive(frame, item.start, routine);
        }
    }
    if (suspended) return;
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = frame.plan.code.at(starts, i);
        const site = frame.plan.code.start(start).site;
        if (is<Edge>(site) && site.way.same(way)) arrive(frame, start, routine);
    }
}

export function before(frame: Frame, id: OperationId, routine: mut<Routine>): boolean {
    const starts = frame.plan.code.starts(id);
    let installed = false;
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = frame.plan.code.at(starts, i);
        const site = frame.plan.code.start(start).site;
        if (!is<Possible>(frame.plan.code.answer(start))) continue;
        if (is<Replace | Shorten>(site)) installed = true;
        if (is<Replace | Shorten | Suspend>(site)) arrive(frame, start, routine);
    }
    return installed;
}

export function enter(frame: Frame, block: uint32 | null, routine: mut<Routine>): void {
    const points = frame.plan.code.boundaries(frame.scope);
    for (let i: uint32 = 0; i < points.count; i += 1) {
        const id = frame.plan.code.at(points, i);
        const site = frame.plan.code.start(id).site;
        if (block === null ? is<EnterBody>(site) : is<Empty>(site) && site.block.position === block) arrive(frame, id, routine);
    }
}

function transferLast(source: mut<Statement[]>, destination: mut<Statement[]>): void {
    const item = source.pop();
    if (item === null) throw new Error("Missing failure statement");
    destination.add(move(item));
}

// Emit the checked edge once. A throw already reaches the enclosing CLR
// handler. Only local work needs a guard around the failing operation.
export function openFailure(frame: Frame, id: OperationId, routine: mut<Routine>): Statement[] | null {
    if (!frame.plan.code.fails(id)) return null;
    const first = routine.statements.count;
    edge(frame, id, wayFailed, routine);
    if (first === routine.statements.count) return null;
    let saved: Statement[] = [];
    while (routine.statements.count > first) transferLast(routine.statements, saved);
    let start = new Try(null);
    start.operation = id.position;
    routine.statements.add(start);
    return move(saved);
}

export function closeFailure(id: OperationId, saved: mut<Statement[]>, routine: mut<Routine>): void {
    routine.statements.add(new Cleanup(id.position));
    while (saved.count !== 0) transferLast(saved, routine.statements);
    routine.statements.add(new EndCondition(false));
    routine.statements.add(new End());
}

// A non-null first can be the first action of the enclosing scope.
// The checked interval excludes after, even on an outward transfer.
function localWork(exit: ScopeExit): boolean {
    const first = exit.first;
    const after = exit.after;
    return first !== null && (after === null || !first.same(after));
}

// A region may distinguish several destinations without a single
// action here. Each start still emits its own transfer through arrive.
// Only the native finally and its write-only selector can disappear.
export function protects(plan: Plan, scope: ScopeId, region: Region): boolean {
    for (let i: uint32 = 0; i < rowCount(region.cases); i += 1) {
        const exits = plan.code.exits(rowAt(region.cases, i).starts.at(0));
        for (let j: uint32 = 0; j < exits.count; j += 1) {
            const exit = plan.code.exit(plan.code.at(exits, j));
            if (exit.scope.same(scope) && localWork(exit)) return true;
        }
    }
    return false;
}

export function handler(frame: Frame, scope: ScopeId, region: Region, routine: mut<Routine>): void {
    routine.statements.add(new Cleanup(null));
    for (let i: uint32 = 0; i < rowCount(region.cases); i += 1) {
        const item = rowAt(region.cases, i);
        if (!routine.selectedCases.has(`${scope.position}/${item.number}`)) continue;
        const start = item.starts.at(0);
        const exits = frame.plan.code.exits(start);
        for (let j: uint32 = 0; j < exits.count; j += 1) {
            const exit = frame.plan.code.exit(frame.plan.code.at(exits, j));
            if (!exit.scope.same(scope) || !localWork(exit)) continue;
            routine.statements.add(new SelectCase(scope.position, item.number, true));
            release(frame.plan, scope, exit.first, exit.after, routine);
            routine.statements.add(new End());
        }
    }
    routine.statements.add(new End());
}
