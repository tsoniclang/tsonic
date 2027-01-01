import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { fits } from "../../base/order/range.js";
import type { BodyRows } from "../../core/bodies/body.js";
import {
    Edge,
    type EdgeWay,
    wayClosed,
    wayCompleted,
    wayEnded,
    wayFailed,
    wayLeft,
    wayNo,
    wayYes,
} from "../../core/bodies/edge.js";
import {
    type Action,
    type ActionId,
    ByFlag,
    EndRemaining,
    IfReady,
    Install,
    RunEnd,
    Select,
    AfterLoop,
    type Answer,
    Closer,
    Stop,
    Caller,
    CallerError,
    Completed,
    Empty,
    EnterBody,
    FailedEnd,
    Finalizer,
    First,
    Handler,
    Impossible,
    LoopBody,
    LoopStep,
    Next,
    Paused,
    Possible,
    Replace,
    ResumeWaiting,
    type Route,
    Context,
    type ClosingId,
    type WaitingId,
    type Waiting,
    type Closing,
    Shorten,
    type Start,
    type StartId,
    Suspend,
    type Site,
} from "../../core/bodies/release.js";
import type { Facts, Verified } from "../../core/bodies/verified.js";
import { suspends } from "../../core/bodies/walk.js";
import {
    Breaking,
    Continuing,
    Returning,
    Unreachable,
    Value,
    ClosingBody,
    Normal,
    NoSuchOutcome,
    Raising,
    type Reason,
    Void,
} from "../../core/bodies/ways.js";
import { Blocks, validIntervals, validOldPart, validProof, validShortening } from "./evidence.js";
import { Call } from "../../core/operations/call.js";
import {
    Advance,
    BreakExit,
    Choose,
    ContinueExit,
    Leave,
    Loop,
    Protect,
    ThrowExit,
} from "../../core/operations/control.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { Write } from "../../core/operations/transfer.js";
import type { Block } from "../../core/storage/block.js";
import { rootScope, type ScopeId, type ScopeMark } from "../../core/storage/marks.js";
import type { Taken } from "../../core/storage/place.js";
import type { Run, VerifiedPool } from "../../core/storage/run.js";
import type { Slot } from "../../core/storage/slot.js";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../../platform/list.js";

function sameValue(left: Taken, right: Taken): boolean {
    if (is<Id<Slot>>(left)) {
        return is<Id<Slot>>(right) && left.same(right);
    }
    return !is<Id<Slot>>(right) && left.same(right);
}

function validAnswer(facts: Facts, answer: Answer): boolean {
    if (is<Possible>(answer)) {
        return answer.route.position < facts.routes.count();
    }
    return answer.proof.position < facts.proofs.count();
}

class Pending implements ImplicitlyCopyable {
    readonly id: ActionId;
    readonly complete: boolean;
    constructor(id: ActionId, complete: boolean) {
        this.id = id;
        this.complete = complete;
    }
}

function visit(stack: mut<List<Pending>>, id: ActionId | null): void {
    if (id !== null) {
        appendRow(stack, new Pending(id, false));
    }
}

// Every successful arm must perform exactly the same number of stores before
// rejoining its suffix. A failed action abandons that continuation entirely.
function stores(counts: PairIndex, id: ActionId | null): uint32 {
    return id === null ? 0 : (counts.lookup(id.position, 0) ?? 2);
}

// An action in a Select arm returns normally to its caller, but fails
// directly to the error destination. Count each kind of exit separately.
function failures(counts: PairIndex, id: ActionId | null): uint32 | null {
    return id === null ? null : counts.lookup(id.position, 1);
}

function countStores(facts: Facts, id: ActionId, write: OperationId, counts: mut<PairIndex>): boolean {
    const action = facts.actions.at(id);
    const work = action.work;
    let own: uint32 = 0;
    let failed: uint32 | null = null;
    if (is<Install>(work)) {
        if (!work.write.same(write)) {
            return false;
        }
        own = 1;
    } else if (is<Select>(work)) {
        own = stores(counts, work.yes);
        if (own !== stores(counts, work.no)) {
            return false;
        }
        const a = failures(counts, work.yes);
        const b = failures(counts, work.no);
        if (a !== null && b !== null && a !== b) {
            return false;
        }
        failed = a ?? b;
    }
    const failure = action.failure;
    if (is<Possible>(failure)) {
        const route = facts.routes.at(failure.route);
        if (is<Completed>(route.to) || (!is<Raising>(route.reason) && !is<ClosingBody>(route.reason))) {
            return false;
        }
        failed = stores(counts, route.first);
        const again = failures(counts, route.first);
        if (again !== null && again !== failed) {
            return false;
        }
    }
    const later = failures(counts, action.then);
    if (later !== null) {
        if (failed !== null && failed !== own + later) {
            return false;
        }
        failed = own + later;
    }
    const normal = own + stores(counts, action.then);
    if (normal > 1 || (failed !== null && failed > 1)) {
        return false;
    }
    counts.insert(id.position, 0, normal);
    if (failed !== null) {
        counts.insert(id.position, 1, failed);
    }
    return true;
}

function validWork(checked: Verified, action: Action): boolean {
    const facts: borrow<Facts> = checked.facts;
    if (!validAnswer(facts, action.failure) || action.scope.position >= checked.body.rows.scopes.count()) {
        return false;
    }
    const work = action.work;
    if (is<RunEnd>(work)) {
        if (work.step.position >= facts.releases.count()) {
            return false;
        }
        const step = facts.releases.at(work.step);
        if (step.place.position >= checked.body.rows.places.count()) {
            return false;
        }
        const guard = step.when;
        return !is<ByFlag>(guard) || guard.flag.position < facts.flags.count();
    }
    if (is<EndRemaining>(work)) {
        return work.parts.position < facts.parts.count();
    }
    if (is<Select>(work) || is<Install>(work)) {
        const failure = action.failure;
        if (!is<Impossible>(failure) || !is<NoSuchOutcome>(facts.proofs.at(failure.proof))) {
            return false;
        }
    }
    if (is<Select>(work)) {
        return work.flag.position < facts.flags.count();
    }
    if (is<Install>(work)) {
        if (work.write.position >= checked.body.rows.operations.count()) {
            return false;
        }
        const op = checked.body.rows.operations.at(work.write).operation;
        return is<Write>(op) && op.place.same(work.place) && sameValue(op.value, work.value);
    }
    return true;
}

export function validInstall(checked: Verified, write: OperationId, route: Route): boolean {
    const to = route.to;
    if (!is<Normal>(route.reason) || !is<Completed>(to) || !to.operation.same(write)) {
        return false;
    }
    if (!validOldPart(checked, write, route.first)) {
        return false;
    }
    const facts: borrow<Facts> = checked.facts;
    let stack = createList<Pending>();
    visit(stack, route.first);
    let seen = new PairIndex();
    let counts = new PairIndex();
    while (rowCount(stack) !== 0) {
        const step = popRow(stack);
        const id = step.id;
        if (id.position >= facts.actions.count()) {
            return false;
        }
        const action = facts.actions.at(id);
        if (step.complete) {
            if (!countStores(facts, id, write, counts)) {
                return false;
            }
        } else if (counts.lookup(id.position, 0) === null) {
            if (seen.insert(id.position, 0, 1) !== null || !validWork(checked, action)) {
                return false;
            }
            appendRow(stack, new Pending(id, true));
            visit(stack, action.then);
            const work = action.work;
            if (is<Select>(work)) {
                visit(stack, work.yes);
                visit(stack, work.no);
            }
            if (is<RunEnd>(work) && is<IfReady>(facts.releases.at(work.step).when)) {
                return false;
            }
            const failure = action.failure;
            if (is<Possible>(failure)) {
                visit(stack, facts.routes.at(failure.route).first);
            }
        }
    }
    const failed = failures(counts, route.first);
    return stores(counts, route.first) === 1 && (failed === null || failed === 1);
}

function edgeKey(way: EdgeWay): uint32 | null {
    if (way.same(wayCompleted)) {
        return 1;
    }
    if (way.same(wayFailed)) {
        return 2;
    }
    if (way.same(wayClosed)) {
        return 3;
    }
    if (way.same(wayLeft)) {
        return 4;
    }
    if (way.same(wayYes)) {
        return 5;
    }
    if (way.same(wayNo)) {
        return 6;
    }
    return way.same(wayEnded) ? 7 : null;
}

function operationOf(site: Site): OperationId | null {
    if (is<Edge>(site)) {
        return site.operation;
    }
    if (is<Replace>(site)) {
        return site.write;
    }
    if (is<Shorten>(site)) {
        return site.call;
    }
    if (is<Suspend>(site)) {
        return site.operation;
    }
    return null;
}

function siteKey(site: Site): uint32 | null {
    if (is<Edge>(site)) {
        return edgeKey(site.way);
    }
    if (is<Replace>(site)) {
        return 8;
    }
    if (is<Shorten>(site)) {
        return 9;
    }
    if (is<Suspend>(site)) {
        return 10;
    }
    if (is<EnterBody>(site)) {
        return 11;
    }
    return is<Empty>(site) ? 12 : 13;
}
function siteIndex(site: Site): uint32 {
    const operation = operationOf(site);
    if (operation !== null) {
        return operation.position;
    }
    if (is<Empty>(site)) {
        return site.block.position;
    }
    return is<FailedEnd>(site) ? site.action.position : 0;
}

function intern(keys: mut<PairIndex>, a: uint32, b: uint32): uint32 {
    const next = keys.count();
    return keys.insert(a, b, next) ?? next;
}

// The waiting and closing links are both part of the local site key.
class Starts {
    private sites: PairIndex;
    private contexts: PairIndex;
    private keys: PairIndex;
    private listed: Uint32Vector;

    constructor(count: uint32) {
        this.sites = new PairIndex();
        this.contexts = new PairIndex();
        this.keys = new PairIndex();
        this.listed = zeros(count);
    }

    insert(this: mut<Starts>, start: Start, index: uint32): boolean {
        const site = start.site;
        const waiting = start.waiting;
        const closing = start.closing;
        const key = siteKey(site);
        if (key === null) {
            return false;
        }
        const context = intern(
            this.contexts,
            waiting === null ? 0 : waiting.position + 1,
            closing === null ? 0 : closing.position + 1,
        );
        return this.keys.insert(intern(this.sites, key, siteIndex(site)), context, index) === null;
    }

    has(site: Site): boolean {
        const key = siteKey(site);
        return key !== null && this.sites.lookup(key, siteIndex(site)) !== null;
    }

    list(
        this: mut<Starts>,
        facts: Facts,
        blocks: Blocks,
        run: Run<Start, VerifiedPool>,
        owner: OperationId | ScopeId,
    ): boolean {
        if (!fits(run.first, run.count, facts.pool.count())) {
            return false;
        }
        for (let i: uint32 = 0; i < run.count; i += 1) {
            const id = facts.pool.at(run, i);
            if (id.position >= this.listed.count() || this.listed.at(id.position) !== 0) {
                return false;
            }
            this.listed.replace(id.position, 1);
            const site = facts.starts.at(id).site;
            const op = operationOf(site);
            if (is<Id<OperationRow>>(owner)) {
                if (op === null || !op.same(owner)) {
                    return false;
                }
            } else {
                if (op !== null) {
                    return false;
                }
                if (is<EnterBody>(site) && !owner.same(rootScope())) {
                    return false;
                }
                if (is<Empty>(site) && blocks.scope.at(site.block.position) !== owner.position) {
                    return false;
                }
                if (is<FailedEnd>(site) && !facts.actions.at(site.action).scope.same(owner)) {
                    return false;
                }
            }
        }
        return true;
    }

    complete(): boolean {
        for (let i: uint32 = 0; i < this.listed.count(); i += 1) {
            if (this.listed.at(i) === 0) {
                return false;
            }
        }
        return this.has(new EnterBody());
    }
}

function sameAnswer(answer: Answer, other: Answer): boolean {
    if (is<Possible>(answer)) {
        return is<Possible>(other) && answer.route.same(other.route);
    }
    return is<Impossible>(other) && answer.proof.same(other.proof);
}

function entry(checked: Verified, start: Start, answer: Answer): boolean {
    if (start.waiting !== null || start.closing !== null || !is<Possible>(answer)) {
        return false;
    }
    const route = checked.facts.routes.at(answer.route);
    const to = route.to;
    const context = checked.arrival(answer.route);
    return (
        is<Normal>(route.reason) &&
        route.first === null &&
        is<First>(to) &&
        to.block.position === 0 &&
        context.waiting === null &&
        context.closing === null
    );
}

function endBlock(checked: Verified, blocks: Blocks, index: uint32, route: Route): boolean {
    if (!is<Normal>(route.reason)) {
        return false;
    }
    const to = route.to;
    if (index === 0) {
        return is<Stop>(to) || (is<Caller>(to) && is<Void>(to.result) && checked.body.result === null);
    }
    const id = new Id<OperationRow>(blocks.parent.at(index));
    const op = checked.body.rows.operations.at(id).operation;
    const arm = blocks.arm.at(index);
    if (is<Loop>(op)) {
        if (arm === 0) {
            return is<LoopStep>(to) && to.loop.same(op.mark);
        }
        return is<LoopBody>(to) && to.loop.same(op.mark);
    }
    if (is<Protect>(op) && op.finalizer !== null) {
        const last: uint32 = op.handler === null ? 1 : 2;
        if (arm === last) {
            return is<ResumeWaiting>(to);
        }
        return is<Finalizer>(to) && checked.facts.waiting.at(to.waiting).protect.same(id);
    }
    return is<Completed>(to) && to.operation.same(id);
}

function validEdge(checked: Verified, blocks: Blocks, edge: Edge, route: Route, closing: boolean): boolean {
    const id = edge.operation;
    const op = checked.body.rows.operations.at(id).operation;
    const way = edge.way;
    const to = route.to;
    if (way.same(wayCompleted)) {
        if (!checked.completes(id) || is<Leave>(op)) {
            return false;
        }
        const next = blocks.sibling.at(id.position);
        if (next === 0) {
            return endBlock(checked, blocks, blocks.enclosing.at(id.position), route);
        }
        return is<Normal>(route.reason) && is<Next>(to) && to.operation.position + 1 === next;
    }
    if (way.same(wayFailed)) {
        return checked.fails(id) && validFailure(closing, route);
    }
    if (way.same(wayClosed)) {
        return suspends(op) && is<ClosingBody>(route.reason);
    }
    if (way.same(wayLeft)) {
        return is<Leave>(op) && validLeave(op, route, closing);
    }
    if (!is<First>(to) || !is<Normal>(route.reason) || to.block.position === 0) {
        return false;
    }
    if (blocks.parent.at(to.block.position) !== id.position) {
        return false;
    }
    if (way.same(wayEnded)) {
        return is<Advance>(op);
    }
    if (!is<Choose>(op)) {
        return false;
    }
    const side: uint32 = way.same(wayYes) ? 0 : 1;
    return blocks.arm.at(to.block.position) === side;
}

function validLeave(op: Leave, route: Route, closing: boolean): boolean {
    const exit = op.exit;
    const reason = route.reason;
    if (is<BreakExit>(exit)) {
        return is<Breaking>(reason) && reason.loop.same(exit.loop);
    }
    if (is<ContinueExit>(exit)) {
        return is<Continuing>(reason) && reason.loop.same(exit.loop);
    }
    if (is<ThrowExit>(exit)) {
        return validFailure(closing, route);
    }
    if (!is<Returning>(reason)) {
        return false;
    }
    const value = exit.value;
    const result = reason.result;
    if (value === null) {
        return is<Void>(result);
    }
    return is<Value>(result) && result.slot.same(value);
}

function validSite(checked: Verified, blocks: Blocks, id: StartId): boolean {
    const facts: borrow<Facts> = checked.facts;
    const start = facts.starts.at(id);
    const site = start.site;
    const answer = checked.answer(id);
    if (!validAnswer(facts, answer)) {
        return false;
    }
    const waiting = start.waiting;
    const closing = start.closing;
    if (waiting !== null && waiting.position >= facts.waiting.count()) {
        return false;
    }
    if (closing !== null && closing.position >= facts.closings.count()) {
        return false;
    }
    const replacement = facts.replaced.at(id);
    if (replacement !== null && replacement.position >= facts.replacements.count()) {
        return false;
    }
    if ((is<Replace>(site) && is<Possible>(answer)) !== (replacement !== null)) {
        return false;
    }
    if (is<Possible>(answer) && !validContext(checked, blocks, start, answer)) {
        return false;
    }
    if (is<EnterBody>(site)) {
        return entry(checked, start, answer);
    }
    if (is<Empty>(site)) {
        if (site.block.position >= facts.blocks.count() || facts.blocks.at(site.block).count !== 0) {
            return false;
        }
        if (is<Impossible>(answer)) {
            return site.block.position !== 0 && is<Unreachable>(facts.proofs.at(answer.proof));
        }
        return endBlock(checked, blocks, site.block.position, facts.routes.at(answer.route));
    }
    if (is<FailedEnd>(site)) {
        if (is<Possible>(answer)) {
            const route = facts.routes.at(answer.route);
            if (!validFailure(escapes(facts, blocks, closing, route), route)) {
                return false;
            }
        }
        return sameAnswer(facts.actions.at(site.action).failure, answer);
    }
    const opId = operationOf(site);
    if (opId === null || opId.position >= checked.body.rows.operations.count()) {
        return false;
    }
    const op = checked.body.rows.operations.at(opId).operation;
    if (is<Replace>(site) && !is<Write>(op)) {
        return false;
    }
    if (is<Shorten>(site) && !is<Call>(op)) {
        return false;
    }
    if (is<Suspend>(site) && !suspends(op)) {
        return false;
    }
    if (is<Impossible>(answer)) {
        return validProof(checked, opId, site, facts.proofs.at(answer.proof));
    }
    if (!checked.reached(opId)) {
        return false;
    }
    const route = facts.routes.at(answer.route);
    if (is<Edge>(site)) {
        return validEdge(checked, blocks, site, route, escapes(facts, blocks, closing, route));
    }
    if (is<Replace>(site)) {
        return validInstall(checked, opId, route);
    }
    const to = route.to;
    if (is<Suspend>(site)) {
        return closing === null && is<Paused>(to) && to.point.same(opId);
    }
    return is<Completed>(to) && to.operation.same(opId) && validShortening(checked, opId, route.first);
}

function escapes(facts: Facts, blocks: Blocks, closing: ClosingId | null, route: Route): boolean {
    if (closing === null) {
        return false;
    }
    const to = route.to;
    if (!is<Finalizer>(to)) {
        return true;
    }
    const suspension = facts.closings.at(closing).point;
    const protect = facts.waiting.at(to.waiting).protect;
    return branch(blocks, blocks.enclosing.at(suspension.position), protect) !== null;
}

// A failure during close can still be handled inside cleanup. Escaping
// that cleanup keeps the close and its last error together.
export function validFailure(closing: boolean, route: Route): boolean {
    const reason = route.reason;
    if (!closing || is<Handler>(route.to)) {
        return is<Raising>(reason);
    }
    return is<ClosingBody>(reason) && reason.error !== null;
}

export function validPair(route: Route): boolean {
    const reason = route.reason;
    const to = route.to;
    if (is<Finalizer>(to)) {
        return true;
    }
    if (is<Continuing>(reason)) {
        if (is<LoopStep>(to)) {
            return reason.loop.same(to.loop);
        }
        return is<LoopBody>(to) && reason.loop.same(to.loop);
    }
    if (is<Breaking>(reason)) {
        return is<AfterLoop>(to) && reason.loop.same(to.loop);
    }
    if (is<Returning>(reason)) {
        return is<Caller>(to);
    }
    if (is<Raising>(reason)) {
        return is<Handler>(to) || (is<CallerError>(to) && to.error.same(reason.error));
    }
    if (is<ClosingBody>(reason)) {
        if (!is<Closer>(to)) {
            return false;
        }
        const error = reason.error;
        const given = to.error;
        return error === null ? given === null : given !== null && error.same(given);
    }
    return (
        is<First>(to) ||
        is<Next>(to) ||
        is<Completed>(to) ||
        is<LoopBody>(to) ||
        is<LoopStep>(to) ||
        is<Paused>(to) ||
        is<ResumeWaiting>(to) ||
        is<Stop>(to) ||
        (is<Caller>(to) && is<Void>(to.result))
    );
}

function saved(reason: Reason, pending: Reason): boolean {
    if (is<Breaking>(reason)) {
        return is<Breaking>(pending) && reason.loop.same(pending.loop);
    }
    if (is<Continuing>(reason)) {
        return is<Continuing>(pending) && reason.loop.same(pending.loop);
    }
    if (is<Raising>(reason)) {
        return is<Raising>(pending);
    }
    if (is<ClosingBody>(reason)) {
        return is<ClosingBody>(pending) && (reason.error === null) === (pending.error === null);
    }
    if (is<Returning>(reason)) {
        return is<Returning>(pending);
    }
    return is<Normal>(pending);
}

// Index of the child that covers the departure. Null excludes a handler
// in a sibling, even when that handler uses the same error slot.
function branch(blocks: Blocks, index: uint32, protect: OperationId): uint32 | null {
    let at = index;
    while (at !== 0) {
        const parent = blocks.parent.at(at);
        if (parent === protect.position) {
            return blocks.arm.at(at);
        }
        at = blocks.enclosing.at(parent);
    }
    return null;
}

function sameId<T>(left: Id<T> | null, right: Id<T> | null): boolean {
    return left === null ? right === null : right !== null && left.same(right);
}

// An inherited parent is a parameter of the local row. The caller
// binds its own waiting transfer at that enclosing finalizer.
function binds(facts: Facts, parent: WaitingId | null, active: WaitingId | null): boolean {
    if (parent === null || active === null) {
        return parent === null && active === null;
    }
    const entry = facts.waiting.at(parent);
    const bound = facts.waiting.at(active);
    return entry.protect.same(bound.protect) && sameId<Closing>(entry.closing, bound.closing);
}

function matches(left: Context, right: Context): boolean {
    return sameId<Waiting>(left.waiting, right.waiting) && sameId<Closing>(left.closing, right.closing);
}

// A local catch can leave an inner finalizer while the outer
// finalizer is still running. Only displaced rows lose their bindings.
function retained(checked: Verified, blocks: Blocks, start: Start, at: uint32): Context {
    const facts: borrow<Facts> = checked.facts;
    let waiting: WaitingId | null = start.waiting;
    let closing: ClosingId | null = start.closing;
    let left = facts.waiting.count();
    while (waiting !== null) {
        if (left === 0) {
            throw new Error("Cycle in waiting parents");
        }
        left -= 1;
        const row = facts.waiting.at(waiting);
        const protect = checked.body.rows.operations.at(row.protect).operation;
        const side = branch(blocks, at, row.protect);
        if (is<Protect>(protect) && side !== null && side !== 0 && (protect.handler === null || side === 2)) {
            break;
        }
        waiting = row.parent;
        if (is<ClosingBody>(row.reason)) {
            closing = waiting === null ? null : facts.waiting.at(waiting).closing;
        }
    }
    return new Context(waiting, closing);
}

export function validContext(checked: Verified, blocks: Blocks, start: Start, answer: Possible): boolean {
    const facts: borrow<Facts> = checked.facts;
    const route = facts.routes.at(answer.route);
    const to = route.to;
    const arrival = checked.arrival(answer.route);
    const waiting = start.waiting;
    const closing = start.closing;
    if (is<Caller>(to) || is<CallerError>(to) || is<Stop>(to) || is<Closer>(to)) {
        return arrival.waiting === null && arrival.closing === null;
    }
    if (is<ResumeWaiting>(to)) {
        const row = facts.waiting.at(to.waiting);
        return waiting !== null && waiting.same(to.waiting) && matches(arrival, new Context(row.parent, row.closing));
    }
    if (is<AfterLoop>(to)) {
        return matches(arrival, retained(checked, blocks, start, blocks.loops.at(to.loop.position)));
    }
    if (is<LoopBody>(to)) {
        return matches(arrival, retained(checked, blocks, start, blocks.loops.at(to.loop.position)));
    }
    if (is<LoopStep>(to)) {
        return matches(arrival, retained(checked, blocks, start, blocks.loops.at(to.loop.position)));
    }
    if (!is<Handler>(to) && !is<Finalizer>(to)) {
        return true;
    }
    const protect = is<Handler>(to) ? to.protect : facts.waiting.at(to.waiting).protect;
    const op = checked.body.rows.operations.at(protect).operation;
    if (!is<Protect>(op)) {
        return false;
    }
    const site = start.site;
    const source = operationOf(site);
    let child: uint32 | null = null;
    if (source !== null) {
        child = branch(blocks, blocks.enclosing.at(source.position), protect);
    }
    if (is<Empty>(site)) {
        child = branch(blocks, site.block.position, protect);
    }
    if (child === null && !is<FailedEnd>(site)) {
        return false;
    }
    const keep = retained(checked, blocks, start, blocks.enclosing.at(protect.position));
    if (is<Handler>(to)) {
        const handler = op.handler;
        if (handler === null || !handler.error.same(to.error) || (child !== null && child !== 0)) {
            return false;
        }
        if (
            closing !== null &&
            branch(blocks, blocks.enclosing.at(facts.closings.at(closing).point.position), protect) !== null
        ) {
            return false;
        }
        return matches(arrival, keep);
    }
    if (op.finalizer === null || (child !== null && child !== 0 && (op.handler === null || child !== 1))) {
        return false;
    }
    const pushed = facts.waiting.at(to.waiting);
    const parent = pushed.parent;
    const now = arrival.waiting;
    if (now === null || !now.same(to.waiting) || !saved(route.reason, pushed.reason)) {
        return false;
    }
    if (!binds(facts, parent, keep.waiting) || !sameId<Closing>(pushed.closing, arrival.closing)) {
        return false;
    }
    if (!is<ClosingBody>(route.reason) && !sameId<Closing>(pushed.closing, start.closing)) {
        return false;
    }
    const resume = facts.routes.at(pushed.resume);
    if (is<Raising>(pushed.reason)) {
        return validFailure(escapes(facts, blocks, pushed.closing, resume), resume);
    }
    return saved(pushed.reason, resume.reason);
}

function listed(checked: Verified, starts: mut<Starts>, blocks: Blocks): boolean {
    const facts: borrow<Facts> = checked.facts;
    const rows: borrow<BodyRows> = checked.body.rows;
    for (let i: uint32 = 0; i < rows.scopes.count(); i += 1) {
        const id = new Id<ScopeMark>(i);
        if (!starts.list(facts, blocks, checked.boundaries(id), id)) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < facts.blocks.count(); i += 1) {
        if (facts.blocks.at(new Id<Block>(i)).count === 0 && !starts.has(new Empty(new Id<Block>(i)))) {
            return false;
        }
    }
    let used = zeros(facts.releases.count());
    let remaining = facts.releases.count();
    for (let i: uint32 = 0; i < facts.actions.count(); i += 1) {
        const action = facts.actions.at(new Id<Action>(i));
        if (
            !validWork(checked, action) ||
            (is<Possible>(action.failure) && !starts.has(new FailedEnd(new Id<Action>(i))))
        ) {
            return false;
        }
        const work = action.work;
        if (is<RunEnd>(work) && used.at(work.step.position) === 0) {
            used.replace(work.step.position, 1);
            remaining -= 1;
        }
    }
    if (remaining !== 0) {
        return false;
    }
    for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        if (!starts.list(facts, blocks, checked.starts(id), id)) {
            return false;
        }
        const op = rows.operations.at(id).operation;
        if (checked.completes(id) && !starts.has(new Edge(id, wayCompleted))) {
            return false;
        }
        if (checked.fails(id) && !is<Leave>(op) && !starts.has(new Edge(id, wayFailed))) {
            return false;
        }
        if (is<Leave>(op) && !starts.has(new Edge(id, wayLeft))) {
            return false;
        }
        if (is<Choose>(op) && (!starts.has(new Edge(id, wayYes)) || !starts.has(new Edge(id, wayNo)))) {
            return false;
        }
        if (is<Advance>(op) && !starts.has(new Edge(id, wayEnded))) {
            return false;
        }
        if (is<Write>(op) && !starts.has(new Replace(id))) {
            return false;
        }
        if (suspends(op) && (!starts.has(new Suspend(id)) || !starts.has(new Edge(id, wayClosed)))) {
            return false;
        }
    }
    return starts.complete();
}

export function validDepartures(checked: Verified): boolean {
    const facts: borrow<Facts> = checked.facts;
    const n = facts.starts.count();
    if (facts.answers.count() !== n || facts.spans.count() !== n || facts.replaced.count() !== n) {
        return false;
    }
    if (
        facts.arrivals.count() !== facts.routes.count() ||
        facts.boundaries.count() !== checked.body.rows.scopes.count()
    ) {
        return false;
    }
    let blocks = new Blocks(
        facts.blocks.count(),
        checked.body.rows.operations.count(),
        checked.body.rows.loops.count(),
        checked.body.scopeCount(),
    );
    if (!blocks.check(checked)) {
        return false;
    }
    let starts = new Starts(n);
    for (let i: uint32 = 0; i < facts.routes.count(); i += 1) {
        const id = new Id<Route>(i);
        const route = facts.routes.at(id);
        if (!validPair(route)) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < n; i += 1) {
        const id = new Id<Start>(i);
        if (!validSite(checked, blocks, id) || !starts.insert(facts.starts.at(id), i)) {
            return false;
        }
    }
    return listed(checked, starts, blocks) && validIntervals(checked, blocks);
}
