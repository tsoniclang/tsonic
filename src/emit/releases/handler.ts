import type { Plan } from "../slots/plan.js";
import { Edge, type EdgeWay, wayFailed, wayLeft } from "@core/bodies/edge";
import { Empty, EnterBody, Possible, Replace, ResumeWaiting, Shorten, type StartId, Suspend } from "@core/bodies/release";
import { Returning, Breaking, Continuing } from "@core/bodies/ways";
import type { OperationId } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import { rowAt, rowCount } from "@platform/list";
import type { Region } from "@program/targets/control/regions";
import type { Routine } from "../../tree/routine.js";
import { Cleanup, End, SelectCase, When } from "../../tree/statement.js";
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
    if (waiting !== null) routine.statements.add(new When(binding(plan.code, waiting)));
    on(plan, id, routine);
    selectCases(plan, id, routine);
    const route = plan.code.route(answer.route);
    if (is<Replace | Shorten>(site)) release(plan, is<Replace>(site) ? id : null, route.first, null, routine);
    const to = route.to;
    if (is<ResumeWaiting>(to)) {
        const next = plan.code.route(plan.code.waiting(to.waiting).resume);
        depart(plan.code, next.to, false, routine);
    } else {
        const leaving = is<Edge>(site) && site.way.same(wayLeft) && is<Returning | Breaking | Continuing>(route.reason);
        depart(plan.code, to, leaving, routine);
    }
    if (waiting !== null) routine.statements.add(new End());
}

export function edge(frame: Frame, id: OperationId, way: EdgeWay, routine: mut<Routine>): void {
    const starts = frame.plan.code.starts(id);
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

export function failed(frame: Frame, id: OperationId, routine: mut<Routine>): void {
    edge(frame, id, wayFailed, routine);
}

export function handler(frame: Frame, scope: ScopeId, region: Region, routine: mut<Routine>): void {
    routine.statements.add(new Cleanup(null));
    for (let i: uint32 = 0; i < rowCount(region.cases); i += 1) {
        const item = rowAt(region.cases, i);
        const start = item.starts.at(0);
        const exits = frame.plan.code.exits(start);
        for (let j: uint32 = 0; j < exits.count; j += 1) {
            const exit = frame.plan.code.exit(frame.plan.code.at(exits, j));
            if (!exit.scope.same(scope) || exit.first === null) continue;
            routine.statements.add(new SelectCase(scope.position, item.number, true));
            release(frame.plan, scope, exit.first, exit.after, routine);
            routine.statements.add(new End());
        }
    }
    routine.statements.add(new End());
}
