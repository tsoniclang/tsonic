import type { Plan } from "../slots/plan.js";
import { Edge, type EdgeWay, wayFailed, wayLeft, wayClosed, wayEnded, wayCompleted } from "@core/bodies/edge";
import { Id } from "@base/identity/id";
import { isLocal, type Slot } from "@core/storage/slot";
import { whole } from "@program/reads/slot-access";
import { Always, RunEnd, Empty, EnterBody, Possible, Replace, frameError, frameExhausted, frameRequest, frameValue, type FrameSignal, Shorten, type ScopeExit, type StartId, Suspend } from "@core/bodies/release";
import { Returning, Breaking, Continuing } from "@core/bodies/ways";
import type { OperationId } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import { rowAt, rowCount } from "@platform/list";
import type { Region } from "@program/targets/control/regions";
import type { Routine } from "../../tree/routine.js";
import { SelectCase, Try, When } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import { binding, depart } from "../control/finalizer.js";
import { selectCases } from "../control/scope.js";
import { on } from "./flags.js";
import { performs, release } from "./release.js";

function arrive(frame: Frame, id: StartId, routine: mut<Routine>): void {
    const plan: borrow<Plan> = frame.plan;
    const answer = plan.code.answer(id);
    if (!is<Possible>(answer)) return;
    const start = plan.code.start(id);
    const site = start.site;
    const waiting = start.waiting;
    const branch = waiting === null ? null : routine.child();
    if (branch !== null) routine.enter(branch);
    on(plan, id, routine);
    selectCases(plan, id, routine, null);
    const route = plan.code.route(answer.route);
    if (is<Replace | Shorten>(site)) release(plan, is<Replace>(site) ? id : null, route.first, null, routine);
    const leaving = is<Edge>(site) && site.way.same(wayLeft) && is<Returning | Breaking | Continuing>(route.reason);
    depart(plan.code, answer.route, leaving, routine);
    if (waiting !== null && branch !== null) {
        routine.leave();
        routine.branch(new When(binding(plan.code, waiting, start.closing)), branch, null);
    }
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

// A throw reaches the enclosing CLR handler directly unless its checked
// edge carries work. Build that work in a separate handler from the start.
export function openFailure(frame: Frame, id: OperationId, routine: mut<Routine>): boolean {
    if (!frame.plan.code.fails(id)) return false;
    const failed = routine.child();
    routine.enter(failed);
    edge(frame, id, wayFailed, routine);
    routine.leave();
    if (!routine.blocks[failed].work) return false;
    const body = routine.child();
    let start = new Try(body, failed, null);
    start.operation = id.position;
    routine.add(start);
    routine.enter(body);
    return true;
}

// A non-null first can be the first action of the enclosing scope.
// The checked interval excludes after, even on an outward transfer.
function localWork(plan: Plan, exit: ScopeExit, routine: Routine): boolean {
    const after = exit.after;
    for (let id = exit.first; id !== null; id = plan.code.action(id).then) {
        if (after !== null && id.same(after)) break;
        if (plan.projection.changes(id).count() !== 0 || performs(plan, id, routine)) return true;
    }
    return false;
}

// A plain Shared descriptor can use its own storage finally. No other
// occupied slot may be reordered, even on an edge with no local action.
function singleClaim(plan: Plan, scope: ScopeId, routine: Routine): uint32 | null {
    if (routine.outcome !== null) return null;
    let claim: uint32 | null = null;
    for (let i: uint32 = 0; i < routine.slots.count; i += 1) {
        const slot = routine.slots[i];
        if (!slot.storage(scope.position) || slot.type.plainCollection() || routine.omitted.has(i)) continue;
        if (claim !== null || slot.type.handle !== "Shared" || slot.type.ownsElements() || slot.type.policy !== null) return null;
        if (!isLocal(plan.code.body.slot(new Id<Slot>(i)))) return null;
        claim = i;
    }
    return claim;
}

function endsClaim(plan: Plan, exit: ScopeExit, claim: uint32): boolean {
    const id = exit.first;
    if (id === null || plan.projection.fails(id) || plan.projection.changes(id).count() !== 0) return false;
    const action = plan.code.action(id);
    const next = action.then;
    const after = exit.after;
    if (next === null ? after !== null : after === null || !next.same(after)) return false;
    const work = action.work;
    if (!is<RunEnd>(work)) return false;
    const end = plan.code.release(work.step);
    const root = whole(plan.code.body, end.place);
    return root !== null && root.position === claim && is<Always>(end.when);
}

// Each start still implements its own transfer through arrive. Only
// empty intervals or identical storage ends can omit a selector.
export function protects(plan: Plan, scope: ScopeId, region: Region, end: uint32, routine: Routine): boolean {
    const claim = region.after === end ? singleClaim(plan, scope, routine) : null;
    for (let i: uint32 = 0; i < rowCount(region.cases); i += 1) {
        const exits = plan.code.exits(rowAt(region.cases, i).starts.at(0));
        for (let j: uint32 = 0; j < exits.count; j += 1) {
            const exit = plan.code.exit(plan.code.at(exits, j));
            if (!exit.scope.same(scope) || !localWork(plan, exit, routine)) continue;
            if (claim === null || !endsClaim(plan, exit, claim)) return true;
        }
    }
    return false;
}

export function handler(frame: Frame, scope: ScopeId, region: Region, routine: mut<Routine>): void {
    for (let i: uint32 = 0; i < rowCount(region.cases); i += 1) {
        const item = rowAt(region.cases, i);
        if (!routine.selectedCases.has(`${scope.position}/${item.number}`)) continue;
        const start = item.starts.at(0);
        const exits = frame.plan.code.exits(start);
        for (let j: uint32 = 0; j < exits.count; j += 1) {
            const exit = frame.plan.code.exit(frame.plan.code.at(exits, j));
            if (!exit.scope.same(scope) || !localWork(frame.plan, exit, routine)) continue;
            const body = routine.child();
            routine.enter(body);
            release(frame.plan, scope, exit.first, exit.after, routine);
            routine.leave();
            routine.branch(new SelectCase(scope.position, item.number, true), body, null);
        }
    }
}
