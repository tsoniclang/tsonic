import type { Conditions } from "../places/conditions.js";
import { fits } from "../../base/order/range.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Id } from "../../base/identity/id.js";
import { Edge, type EdgeWay, wayClosed, wayCompleted, wayEnded, wayFailed, wayLeft, wayNo, wayYes } from "../../core/bodies/edge.js";
import { suspends } from "../../core/bodies/walk.js";
import { orderedActionUses, orderedUses } from "../../core/bodies/uses.js";
import { rowAt, rowCount } from "../../platform/list.js";
import type { Constant } from "../../core/storage/constant.js";
import { wholeSlot } from "../../core/bodies/fillers.js";
import { type Action, type ActionId, descendingIndex, EndRemaining, type FlagChange, IfReady, Range, RunEnd, type Frame,
    frameError, frameExhausted, frameRequest, frameValue, Caller, Paused, Possible, ResumeWaiting, type Route, Start,
    type StartId, type Site, Suspend, type WaitingId } from "../../core/bodies/release.js";
import { type Facts, Callee, None, type Recipient, type Subject, Thread, type Verified } from "../../core/bodies/verified.js";
import { ExcludedArm, Normal, type Proof, ProvedCheck, ResolvedEffect, Returning, Unreachable, Value, Void } from "../../core/bodies/ways.js";
import { Call, elementUse } from "../../core/operations/call.js";
import { Write } from "../../core/operations/transfer.js";
import { Advance, Await, Choose, Leave, Start as Initial, Yield } from "../../core/operations/control.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { FieldStep, type Place } from "../../core/storage/place.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";

export function validProof(checked: Verified, id: OperationId, site: Site, proof: Proof): boolean {
    if (is<Unreachable>(proof)) return !checked.reached(id);
    if (!is<Edge>(site)) return false;
    const op = checked.body.rows.operations.at(id).operation;
    const way = site.way;
    if (is<ExcludedArm>(proof)) return is<Choose>(op) && (way.same(wayYes) || way.same(wayNo));
    if (is<ResolvedEffect>(proof)) return is<Call | Await | Advance>(op) && way.same(wayFailed) && !checked.fails(id);
    if (is<ProvedCheck>(proof)) return way.same(wayFailed) && !checked.fails(id) && !is<Call>(op);
    if (way.same(wayFailed)) return !checked.fails(id);
    if (way.same(wayCompleted)) return !checked.completes(id);
    if (way.same(wayLeft)) return !is<Leave>(op);
    if (way.same(wayEnded)) return !is<Advance>(op);
    if (way.same(wayClosed)) return !suspends(op);
    return !is<Choose>(op);
}

export function hasExclusions(code: Verified): boolean {
    for (let i: uint32 = 0; i < code.proofCount(); i += 1) {
        if (is<ExcludedArm>(code.proof(new Id<Proof>(i)))) return true;
    }
    return false;
}

// The shape check identifies a choice and an arm. Its actual exclusion
// must follow from the operands and closed constants of this body.
export function validExclusions(code: Verified, conditions: Conditions): boolean {
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        const answer = code.answer(id);
        if (is<Possible>(answer) || !is<ExcludedArm>(code.proof(answer.proof))) continue;
        const site = code.start(id).site;
        if (!is<Edge>(site) || conditions.way(site.operation, site.way.same(wayYes)).reached) return false;
    }
    return true;
}

export function validShortening(code: Verified, id: OperationId, first: ActionId | null): boolean {
    const op = code.body.row(id).operation;
    if (!is<Call>(op) || first === null || op.inputs.count === 0) return false;
    const target = elementUse(op.target);
    if (target === null || !target.operation.effect.elements.releases) return false;
    const work = code.action(first).work;
    if (!is<EndRemaining>(work)) return false;
    const parts = code.remaining(work.parts);
    const source = code.body.taken(code.body.at(op.inputs, 0));
    if (!is<Id<Slot>>(source) || !parts.source.same(source)) return false;
    return is<Range>(parts.live) && parts.live.bounds.same(id) && parts.order.same(descendingIndex);
}

// A projected old occupant can be named by a fresh release place. Field
// positions must agree even when two adjacent fields have the same type.
export function validOldPart(code: Verified, id: OperationId, first: ActionId | null): boolean {
    if (first === null) return true;
    const work = code.action(first).work;
    if (!is<RunEnd>(work)) return true;
    const write = code.body.row(id).operation;
    if (!is<Write>(write)) return false;
    const release = code.release(work.step);
    if (release.place.same(write.place)) return true;
    const left = code.body.place(write.place);
    const right = code.body.place(release.place);
    const a = left.root;
    const b = right.root;
    if (!is<Id<Slot>>(a) || !is<Id<Slot>>(b) || !a.same(b) || left.steps.count !== right.steps.count) return false;
    for (let i: uint32 = 0; i < left.steps.count; i += 1) {
        const x = code.body.step(code.body.rows.pool.at(left.steps, i));
        const y = code.body.step(code.body.rows.pool.at(right.steps, i));
        if (!is<FieldStep>(x) || !is<FieldStep>(y) || x.position !== y.position || !x.type.same(y.type)) return false;
    }
    return true;
}

function sameWaiting(a: WaitingId | null, b: WaitingId | null): boolean {
    return a === null ? b === null : b !== null && a.same(b);
}

function sameSlot(a: SlotId | null, b: SlotId | null): boolean {
    return a === null ? b === null : b !== null && a.same(b);
}

function frameEdge(facts: Facts, frame: Frame, id: StartId, way: EdgeWay): boolean {
    const start = facts.starts.at(id);
    const site = start.site;
    return is<Edge>(site) && site.way.same(way) && site.operation.same(frame.point)
        && sameWaiting(frame.waiting, start.waiting) && start.closing === null;
}

// Delivery reuses the outcome edge. Neither a second frame delivery of the
// same kind nor a delivery into another continuation has a meaning.
function deliveries(checked: Verified, frame: Frame): boolean {
    const facts: borrow<Facts> = checked.facts;
    const op = checked.body.rows.operations.at(frame.point).operation;
    const requests = is<Initial>(op) || is<Yield>(op);
    const count: uint32 = requests ? 1 : is<Advance>(op) ? 3 : 2;
    if (frame.deliveries.count !== count || !frameEdge(facts, frame, frame.close, wayClosed)) return false;
    let success = false;
    let error = false;
    let exhausted = false;
    for (let j: uint32 = 0; j < count; j += 1) {
        const entry = facts.deliveries.at(facts.pool.at(frame.deliveries, j));
        if (entry.kind.same(requests ? frameRequest : frameValue)) {
            if (success || !frameEdge(facts, frame, entry.start, wayCompleted)) return false;
            success = true;
        } else if (entry.kind.same(frameError)) {
            if (requests || error || !frameEdge(facts, frame, entry.start, wayFailed)) return false;
            error = true;
        } else if (entry.kind.same(frameExhausted)) {
            if (!is<Advance>(op) || exhausted || !frameEdge(facts, frame, entry.start, wayEnded)) return false;
            exhausted = true;
        } else return false;
    }
    return true;
}
function present(checked: Verified, frame: Frame, slot: SlotId): boolean {
    const facts: borrow<Facts> = checked.facts;
    for (let i: uint32 = 0; i < frame.live.count; i += 1) {
        const place = facts.live.at(facts.pool.at(frame.live, i)).place;
        if (sameSlot(slot, wholeSlot(checked.body.rows, place))) return true;
    }
    return false;
}

function backing(checked: Verified, frame: Frame): boolean {
    const facts: borrow<Facts> = checked.facts;
    for (let j: uint32 = 0; j < frame.live.count; j += 1) {
        const live = facts.live.at(facts.pool.at(frame.live, j));
        const source = wholeSlot(checked.body.rows, live.place);
        if (source !== null && (sameSlot(source, frame.outstanding) || sameSlot(source, frame.ready))) return false;
        for (let i: uint32 = 0; i < live.indices.count; i += 1) {
            if (!present(checked, frame, facts.pool.at(live.indices, i))) return false;
        }
        for (let i: uint32 = 0; i < live.supports.count; i += 1) {
            let id = facts.pool.at(live.supports, i);
            for (let depth: uint32 = 0; ; depth += 1) {
                if (depth >= facts.supports.count()) return false;
                const support = facts.supports.at(id);
                const root = checked.body.rows.places.at(support.backing).root;
                if (is<Id<Slot>>(root) && !present(checked, frame, root)) return false;
                const parent = support.parent;
                if (parent === null) {
                    if (support.needsParent) return false;
                    break;
                }
                id = parent;
            }
        }
    }
    return true;
}

function closeWork(checked: Verified, frame: Frame, slot: SlotId, ready: boolean): boolean {
    const answer = checked.answer(frame.close);
    if (!is<Possible>(answer)) return false;
    const first = checked.facts.routes.at(answer.route).first;
    if (first === null) return ready;
    const work = checked.facts.actions.at(first).work;
    if (!is<RunEnd>(work)) return ready;
    const release = checked.facts.releases.at(work.step);
    if (!sameSlot(wholeSlot(checked.body.rows, release.place), slot)) return ready && !is<IfReady>(release.when);
    return ready === is<IfReady>(release.when);
}

function validFrame(checked: Verified, frame: Frame): boolean {
    const op = checked.body.rows.operations.at(frame.point).operation;
    if (!deliveries(checked, frame) || !backing(checked, frame)) return false;
    const outstanding = frame.outstanding;
    const ready = frame.ready;
    if (is<Yield>(op)) {
        const item = op.value;
        if (ready === null || outstanding !== null || (is<Id<Slot>>(item) && !item.same(ready))) return false;
        return closeWork(checked, frame, ready, true);
    }
    if (ready !== null) return false;
    if (is<Initial>(op)) return outstanding === null;
    if (outstanding === null || !closeWork(checked, frame, outstanding, false)) return false;
    if (is<Advance>(op)) return op.source.same(outstanding);
    if (!is<Await>(op)) return false;
    const task = op.task;
    return is<Id<Slot>>(task) && task.same(outstanding);
}

function sameSite(a: OperationId | ActionId, b: OperationId | ActionId): boolean {
    if (is<Id<Action>>(a)) return is<Id<Action>>(b) && a.same(b);
    return is<Id<OperationRow>>(b) && a.same(b);
}
function sameSubject(a: Subject, b: Subject): boolean {
    if (is<Id<Place>>(a)) return is<Id<Place>>(b) && a.same(b);
    if (is<Id<Slot>>(a)) return is<Id<Slot>>(b) && a.same(b);
    return is<Id<Constant>>(b) && a.same(b);
}

function sameRecipient(a: Recipient, b: Recipient): boolean {
    if (is<None>(a)) return is<None>(b);
    if (is<Callee>(a)) return is<Callee>(b);
    if (is<Thread>(a)) return is<Thread>(b);
    if (is<Id<Place>>(a)) return is<Id<Place>>(b) && a.same(b);
    return is<Id<Slot>>(b) && a.same(b);
}

function ordered(checked: Verified, site: OperationId | ActionId): boolean {
    const facts: borrow<Facts> = checked.facts;
    const uses = checked.uses(site);
    const expected = is<Id<Action>>(site) ? orderedActionUses(checked.body, facts, site) : orderedUses(checked.body, site);
    if (uses.count !== rowCount(expected)) return false;
    for (let i: uint32 = 0; i < uses.count; i += 1) {
        const use = facts.uses.at(facts.pool.at(uses, i));
        const operand = rowAt(expected, i);
        if (use.order !== i || !sameSite(use.site, site)) return false;
        if (!use.action.same(operand.action) || !sameSubject(use.subject, operand.subject)) return false;
        if (!use.access.same(operand.access) || !sameRecipient(use.recipient, operand.recipient)) return false;
    }
    return true;
}

// A conditional change may read the old value of a flag which is
// assigned unconditionally at the cut. It may not depend on another guard.
function validChanges(facts: Facts): boolean {
    let written = new PairIndex();
    let guarded = new PairIndex();
    let read = new PairIndex();
    for (let i: uint32 = 0; i < facts.changes.count(); i += 1) {
        const change = facts.changes.at(new Id<FlagChange>(i));
        const at = change.at;
        const cut = is<Id<Action>>(at) ? facts.starts.count() + at.position : at.position;
        const value: uint32 = change.value ? 1 : 0;
        const old = written.insert(cut, change.flag.position, value);
        if (old !== null && old !== value) return false;
        const guard = change.unless;
        if (guard === null) continue;
        guarded.insert(cut, change.flag.position, 1);
        read.insert(cut, guard.position, 1);
        if (guarded.lookup(cut, guard.position) !== null || read.lookup(cut, change.flag.position) !== null) return false;
    }
    return true;
}

function delivers(checked: Verified, route: Route, to: Caller): boolean {
    const reason = route.reason;
    const result = to.result;
    const declared = checked.body.result;
    if (is<Void>(result)) return declared === null && (is<Normal>(reason) || (is<Returning>(reason) && is<Void>(reason.result)));
    if (!is<Returning>(reason) || declared === null || !declared.type.same(result.type) || !declared.content.same(result.mode)) return false;
    const value = reason.result;
    return is<Value>(value) && value.type.same(result.type) && value.slot.same(result.slot) && value.mode.same(result.mode);
}
function validIntervals(checked: Verified, id: StartId, crossed: mut<Uint32Vector>): boolean {
    const facts: borrow<Facts> = checked.facts;
    const spans = checked.exits(id);
    if (!fits(spans.first, spans.count, facts.pool.count())) return false;
    for (let j: uint32 = 0; j < spans.count; j += 1) {
        const exit = facts.pool.at(spans, j);
        if (exit.position >= facts.exits.count()) return false;
        const row = facts.exits.at(exit);
        if (!row.start.same(id) || row.scope.position >= checked.body.rows.scopes.count()) return false;
        if (crossed.at(row.scope.position) === id.position + 1) return false;
        crossed.replace(row.scope.position, id.position + 1);
        let at = row.first;
        let limit = facts.actions.count();
        while (at !== null && (row.after === null || !at.same(row.after))) {
            if (limit === 0 || at.position >= facts.actions.count()) return false;
            const action = facts.actions.at(at);
            if (!action.scope.same(row.scope)) return false;
            at = action.then;
            limit -= 1;
        }
        if (at === null && row.after !== null) return false;
    }
    return true;
}

export function validEvidence(checked: Verified): boolean {
    if (!validChanges(checked.facts)) return false;
    const facts: borrow<Facts> = checked.facts;
    for (let i: uint32 = 0; i < facts.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        if (checked.fails(id) && checked.body.error === null) return false;
        if (!ordered(checked, id)) return false;
    }
    for (let i: uint32 = 0; i < facts.actions.count(); i += 1) {
        if (!ordered(checked, new Id<Action>(i))) return false;
    }
    let crossed = zeros(checked.body.scopeCount());
    for (let i: uint32 = 0; i < facts.starts.count(); i += 1) {
        const id = new Id<Start>(i);
        if (!validIntervals(checked, id, crossed)) return false;
        const answer = checked.answer(id);
        if (!is<Possible>(answer)) continue;
        const start = facts.starts.at(id);
        const route = facts.routes.at(answer.route);
        const to = route.to;
        if (is<Caller>(to) && !delivers(checked, route, to)) return false;
        // A pending return can have a different type when the finalizer
        // always replaces it. Check the delivery only on a real resume.
        if (is<ResumeWaiting>(to)) {
            if (!sameWaiting(start.waiting, to.waiting)) return false;
            const saved = facts.routes.at(facts.waiting.at(to.waiting).resume);
            if (is<Caller>(saved.to) && !delivers(checked, saved, saved.to)) return false;
        }
        if (is<Paused>(to)) {
            const frame = facts.frames.at(to.frame);
            if (!is<Suspend>(start.site) || !frame.point.same(to.point) || !sameWaiting(frame.waiting, start.waiting)) return false;
            if (!validFrame(checked, frame)) return false;
        }
    }
    return true;
}
