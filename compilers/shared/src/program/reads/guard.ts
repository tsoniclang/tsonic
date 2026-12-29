import { PairIndex } from "../../base/identity/pair-index.js";
import { Edge, wayFailed } from "../../core/bodies/edge.js";
import {
    AfterLoop,
    Completed,
    Empty,
    LoopBody,
    LoopStep,
    Next,
    Possible,
    type StartId,
} from "../../core/bodies/release.js";
import type { Verified } from "../../core/bodies/verified.js";
import { suspends } from "../../core/bodies/walk.js";
import { BreakExit, Choose, Leave, Loop, Protect, Scope } from "../../core/operations/control.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Block } from "../../core/storage/block.js";
import { type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";
import { type Nesting, Site } from "./nesting.js";

// Part 24 §5. The phase names the entry at which the original test runs.
export class LoopGuard implements ImplicitlyCopyable {
    readonly phase: LoopBody | LoopStep;
    readonly scope: OperationId;
    readonly choice: OperationId;
    readonly exit: OperationId;

    constructor(phase: LoopBody | LoopStep, scope: OperationId, choice: OperationId, exit: OperationId) {
        this.phase = phase;
        this.scope = scope;
        this.choice = choice;
        this.exit = exit;
    }
}

type Target = Next | Completed | LoopBody | LoopStep | AfterLoop;

// The split and its empty true arm are checked boundaries too. Leave failure
// routes at the original operands. A normal edge cannot carry work into the header.
function plain(code: Verified, nesting: Nesting, start: StartId, expected: Target | null): boolean {
    const answer = code.answer(start);
    if (!is<Possible>(answer)) {
        return true;
    }
    if (!nesting.changes.quiet(code, start, answer.route)) {
        return false;
    }
    if (expected === null) {
        return true;
    }
    const to = code.route(answer.route).to;
    if (is<Next>(expected)) {
        return is<Next>(to) && to.operation.same(expected.operation);
    }
    if (is<Completed>(expected)) {
        return is<Completed>(to) && to.operation.same(expected.operation);
    }
    if (is<LoopBody>(expected)) {
        return is<LoopBody>(to) && to.loop.same(expected.loop);
    }
    if (is<LoopStep>(expected)) {
        return is<LoopStep>(to) && to.loop.same(expected.loop);
    }
    return is<AfterLoop>(to) && to.loop.same(expected.loop);
}

function edges(code: Verified, nesting: Nesting, id: OperationId, expected: Target | null): boolean {
    const starts = code.starts(id);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = code.at(starts, i);
        const site = code.start(start).site;
        if (is<Edge>(site) && site.way.same(wayFailed)) {
            continue;
        }
        if (!plain(code, nesting, start, expected)) {
            return false;
        }
    }
    return true;
}

// Work backwards from the predicate. Every earlier operation in the
// condition must be omitted by permission or used inside this expression.
function expression(code: Verified, nesting: Nesting, body: Block): boolean {
    let used = new PairIndex();
    for (let end = body.count; end > 0; end -= 1) {
        const id = code.body.operation(body, end - 1);
        const op = code.body.row(id).operation;
        if (!code.reached(id) || suspends(op) || !edges(code, nesting, id, null)) {
            return false;
        }
        if (nesting.spares(id)) {
            continue;
        }
        if (end !== body.count && (used.lookup(id.position, 0) === null || is<Scope | Choose | Loop | Protect>(op))) {
            return false;
        }
        const uses = code.uses(id);
        for (let i: uint32 = 0; i < uses.count; i += 1) {
            const use = code.use(code.at(uses, i));
            const at = nesting.at(new Site(id, use.order));
            if (at !== null && at.here) {
                used.insert(at.producer.position, 0, 1);
            }
        }
    }
    return true;
}

function candidate(code: Verified, nesting: Nesting, loop: Loop, step: boolean): LoopGuard | null {
    const block = step ? loop.step : loop.body;
    if (block.count === 0) {
        return null;
    }
    const id = code.body.operation(block, step ? block.count - 1 : 0);
    const scope = code.body.row(id).operation;
    if (!is<Scope>(scope) || scope.body.count === 0 || !code.reached(id)) {
        return null;
    }
    const choice = code.body.operation(scope.body, scope.body.count - 1);
    const test = code.body.row(choice).operation;
    if (!is<Choose>(test) || test.yes.count !== 0 || test.no.count !== 1) {
        return null;
    }
    const exit = code.body.operation(test.no, 0);
    const leave = code.body.row(exit).operation;
    if (!is<Leave>(leave)) {
        return null;
    }
    const reason = leave.exit;
    const mark = loop.mark;
    const phase: LoopBody | LoopStep = step ? new LoopStep(mark) : new LoopBody(mark);
    const successor: Target = step
        ? new LoopBody(mark)
        : block.count === 1
          ? new LoopStep(mark)
          : new Next(code.body.operation(block, 1));
    if (!is<BreakExit>(reason) || !reason.loop.same(mark)) {
        return null;
    }
    if (!expression(code, nesting, scope.body) || !edges(code, nesting, id, successor)) {
        return null;
    }
    if (!edges(code, nesting, exit, new AfterLoop(mark))) {
        return null;
    }
    const boundaries = code.boundaries(scope.mark);
    for (let i: uint32 = 0; i < boundaries.count; i += 1) {
        const start = code.at(boundaries, i);
        const site = code.start(start).site;
        if (is<Empty>(site) && !plain(code, nesting, start, new Completed(choice))) {
            return null;
        }
    }
    return new LoopGuard(phase, id, choice, exit);
}

export function guard(code: Verified, nesting: Nesting, loop: OperationId): LoopGuard | null {
    const op = code.body.row(loop).operation;
    if (!is<Loop>(op) || !code.reached(loop) || code.request(loop) !== null) {
        return null;
    }
    const first = candidate(code, nesting, op, false);
    return first === null ? candidate(code, nesting, op, true) : first;
}
