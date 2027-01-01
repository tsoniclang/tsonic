import type { Conditions } from "../places/conditions.js";
import { fits } from "../../base/order/range.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Id } from "../../base/identity/id.js";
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
import type { BodyRows } from "../../core/bodies/body.js";
import { BlockWalk, suspends } from "../../core/bodies/walk.js";
import { orderedActionUses, orderedUses } from "../../core/bodies/accesses.js";
import { rowAt, rowCount } from "../../platform/list.js";
import type { Constant } from "../../core/storage/constant.js";
import { wholeSlot } from "../../core/bodies/fillers.js";
import {
    type Action,
    type ActionId,
    descendingIndex,
    EndRemaining,
    type FlagChange,
    IfReady,
    Range,
    RunEnd,
    type Frame,
    type FrameId,
    type Support,
    frameError,
    frameExhausted,
    frameRequest,
    frameValue,
    Caller,
    Paused,
    Possible,
    ResumeWaiting,
    type Route,
    Start,
    type StartId,
    type Site,
    Suspend,
    type WaitingId,
    type Destination,
    Completed,
    Empty,
    FailedEnd,
    Finalizer,
    Handler,
    Install,
    LoopBody,
    LoopStep,
    AfterLoop,
    Next,
} from "../../core/bodies/release.js";
import {
    type Facts,
    Callee,
    None,
    type Recipient,
    type Subject,
    Thread,
    type Verified,
} from "../../core/bodies/verified.js";
import {
    ExcludedArm,
    Normal,
    type Proof,
    ProvedCheck,
    ResolvedEffect,
    Returning,
    Unreachable,
    Value,
    Void,
} from "../../core/bodies/ways.js";
import { Call, elementUse } from "../../core/operations/call.js";
import { Borrow, Pin, Write } from "../../core/operations/transfer.js";
import { Advance, Await, Choose, Leave, Loop, Scope, Start as Initial, Yield } from "../../core/operations/control.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { Block } from "../../core/storage/block.js";
import { rootScope } from "../../core/storage/marks.js";
import { FieldStep, type Place, type Taken } from "../../core/storage/place.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";

export function validProof(checked: Verified, id: OperationId, site: Site, proof: Proof): boolean {
    if (is<Unreachable>(proof)) {
        return !checked.reached(id);
    }
    if (!is<Edge>(site)) {
        return false;
    }
    const op = checked.body.rows.operations.at(id).operation;
    const way = site.way;
    if (is<ExcludedArm>(proof)) {
        return is<Choose>(op) && (way.same(wayYes) || way.same(wayNo));
    }
    if (is<ResolvedEffect>(proof)) {
        return is<Call | Await | Advance>(op) && way.same(wayFailed) && !checked.fails(id);
    }
    if (is<ProvedCheck>(proof)) {
        return way.same(wayFailed) && !checked.fails(id) && !is<Call>(op);
    }
    if (way.same(wayFailed)) {
        return !checked.fails(id);
    }
    if (way.same(wayCompleted)) {
        return !checked.completes(id);
    }
    if (way.same(wayLeft)) {
        return !is<Leave>(op);
    }
    if (way.same(wayEnded)) {
        return !is<Advance>(op);
    }
    if (way.same(wayClosed)) {
        return !suspends(op);
    }
    return !is<Choose>(op);
}

export function hasExclusions(code: Verified): boolean {
    for (let i: uint32 = 0; i < code.proofCount(); i += 1) {
        if (is<ExcludedArm>(code.proof(new Id<Proof>(i)))) {
            return true;
        }
    }
    return false;
}

// The shape check identifies a choice and an arm. Its actual exclusion
// must follow from the operands and closed constants of this body.
export function validExclusions(code: Verified, conditions: Conditions): boolean {
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        const answer = code.answer(id);
        if (is<Possible>(answer) || !is<ExcludedArm>(code.proof(answer.proof))) {
            continue;
        }
        const site = code.start(id).site;
        if (!is<Edge>(site) || conditions.way(site.operation, site.way.same(wayYes)).reached) {
            return false;
        }
    }
    return true;
}

export function validShortening(code: Verified, id: OperationId, first: ActionId | null): boolean {
    const op = code.body.row(id).operation;
    if (!is<Call>(op) || first === null || op.inputs.count === 0) {
        return false;
    }
    const target = elementUse(op.target);
    if (target === null || !target.use.releases) {
        return false;
    }
    const work = code.action(first).work;
    if (!is<EndRemaining>(work)) {
        return false;
    }
    const parts = code.remaining(work.parts);
    const source = code.body.taken(code.body.at(op.inputs, 0));
    if (!is<Id<Slot>>(source) || !parts.source.same(source)) {
        return false;
    }
    return is<Range>(parts.live) && parts.live.bounds.same(id) && parts.order.same(descendingIndex);
}

// A projected old occupant can be named by a fresh release place. Field
// positions must agree even when two adjacent fields have the same type.
export function validOldPart(code: Verified, id: OperationId, first: ActionId | null): boolean {
    if (first === null) {
        return true;
    }
    const work = code.action(first).work;
    if (!is<RunEnd>(work)) {
        return true;
    }
    const write = code.body.row(id).operation;
    if (!is<Write>(write)) {
        return false;
    }
    const release = code.release(work.step);
    if (release.place.same(write.place)) {
        return true;
    }
    if (release.place.position >= code.body.rows.places.count()) {
        return false;
    }
    const left = code.body.place(write.place);
    const right = code.body.place(release.place);
    if (!left.type.same(right.type)) {
        return false;
    }
    const a = left.root;
    const b = right.root;
    if (!is<Id<Slot>>(a) || !is<Id<Slot>>(b) || !a.same(b) || left.steps.count !== right.steps.count) {
        return false;
    }
    for (let i: uint32 = 0; i < left.steps.count; i += 1) {
        const x = code.body.step(code.body.rows.pool.at(left.steps, i));
        const y = code.body.step(code.body.rows.pool.at(right.steps, i));
        if (!is<FieldStep>(x) || !is<FieldStep>(y) || x.position !== y.position || !x.type.same(y.type)) {
            return false;
        }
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
    return (
        is<Edge>(site) &&
        site.way.same(way) &&
        site.operation.same(frame.point) &&
        sameWaiting(frame.waiting, start.waiting) &&
        start.closing === null
    );
}

// Delivery reuses the outcome edge. Neither a second frame delivery of the
// same kind nor a delivery into another continuation has a meaning.
function deliveries(checked: Verified, frame: Frame): boolean {
    const facts: borrow<Facts> = checked.facts;
    const op = checked.body.rows.operations.at(frame.point).operation;
    const requests = is<Initial>(op) || is<Yield>(op);
    const count: uint32 = requests ? 1 : is<Advance>(op) ? 3 : 2;
    if (frame.deliveries.count !== count || !frameEdge(facts, frame, frame.close, wayClosed)) {
        return false;
    }
    let success = false;
    let error = false;
    let exhausted = false;
    for (let j: uint32 = 0; j < count; j += 1) {
        const entry = facts.deliveries.at(facts.pool.at(frame.deliveries, j));
        if (entry.kind.same(requests ? frameRequest : frameValue)) {
            if (success || !frameEdge(facts, frame, entry.start, wayCompleted)) {
                return false;
            }
            success = true;
        } else if (entry.kind.same(frameError)) {
            if (requests || error || !frameEdge(facts, frame, entry.start, wayFailed)) {
                return false;
            }
            error = true;
        } else if (entry.kind.same(frameExhausted)) {
            if (!is<Advance>(op) || exhausted || !frameEdge(facts, frame, entry.start, wayEnded)) {
                return false;
            }
            exhausted = true;
        } else {
            return false;
        }
    }
    return true;
}
function present(checked: Verified, frame: Frame, slot: SlotId): boolean {
    const facts: borrow<Facts> = checked.facts;
    for (let i: uint32 = 0; i < frame.live.count; i += 1) {
        const place = facts.live.at(facts.pool.at(frame.live, i)).place;
        if (sameSlot(slot, wholeSlot(checked.body.rows, place))) {
            return true;
        }
    }
    return false;
}

// Partition the loan facts by their recorded arrival. Each chain must
// occur once on the operation and once on that frame, on its own holder.
class SavedLoans {
    private expected: PairIndex;
    private matched: uint32;

    constructor() {
        this.expected = new PairIndex();
        this.matched = 0;
    }

    expect(this: mut<SavedLoans>, code: Verified, at: OperationId): boolean {
        const rows = code.live(at);
        for (let i: uint32 = 0; i < rows.count; i += 1) {
            const live = code.livePlace(code.at(rows, i));
            const slot = wholeSlot(code.body.rows, live.place);
            for (let j: uint32 = 0; j < live.supports.count; j += 1) {
                const id = code.at(live.supports, j);
                if (slot === null || !sameSlot(slot, wholeSlot(code.body.rows, code.support(id).at))) {
                    return false;
                }
                const frame = code.facts.saved.lookup(id.position, slot.position);
                if (frame === null || !code.frameRow(new Id<Frame>(frame)).point.same(at)) {
                    return false;
                }
                const row = this.expected.count();
                if (this.expected.insert(frame, id.position, row + 1) !== null) {
                    return false;
                }
            }
        }
        return true;
    }

    match(this: mut<SavedLoans>, frame: FrameId, support: uint32): boolean {
        const row = this.expected.lookup(frame.position, support);
        if (row === null || row === 0) {
            return false;
        }
        this.expected.replaceAt(row - 1, 0);
        this.matched += 1;
        return true;
    }

    complete(facts: Facts): boolean {
        return this.matched === this.expected.count() && this.matched === facts.saved.count();
    }
}

function backing(checked: Verified, frame: Frame, key: FrameId, loans: mut<SavedLoans>): boolean {
    const facts: borrow<Facts> = checked.facts;
    for (let j: uint32 = 0; j < frame.live.count; j += 1) {
        const live = facts.live.at(facts.pool.at(frame.live, j));
        const source = wholeSlot(checked.body.rows, live.place);
        if (source !== null && (sameSlot(source, frame.outstanding) || sameSlot(source, frame.ready))) {
            return false;
        }
        for (let i: uint32 = 0; i < live.indices.count; i += 1) {
            if (!present(checked, frame, facts.pool.at(live.indices, i))) {
                return false;
            }
        }
        for (let i: uint32 = 0; i < live.supports.count; i += 1) {
            let id = facts.pool.at(live.supports, i);
            if (source === null || !loans.match(key, id.position)) {
                return false;
            }
            if (!sameSlot(source, wholeSlot(checked.body.rows, checked.support(id).at))) {
                return false;
            }
            for (let depth: uint32 = 0; ; depth += 1) {
                if (depth >= facts.supports.count()) {
                    return false;
                }
                const support = facts.supports.at(id);
                const root = checked.body.rows.places.at(support.backing).root;
                if (is<Id<Slot>>(root) && !present(checked, frame, root)) {
                    return false;
                }
                const parent = support.parent;
                if (parent === null) {
                    if (support.needsParent) {
                        return false;
                    }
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
    if (!is<Possible>(answer)) {
        return false;
    }
    const first = checked.facts.routes.at(answer.route).first;
    if (first === null) {
        return ready;
    }
    const work = checked.facts.actions.at(first).work;
    if (!is<RunEnd>(work)) {
        return ready;
    }
    const release = checked.facts.releases.at(work.step);
    if (!sameSlot(wholeSlot(checked.body.rows, release.place), slot)) {
        return ready && !is<IfReady>(release.when);
    }
    return ready === is<IfReady>(release.when);
}

function validFrame(checked: Verified, key: FrameId, loans: mut<SavedLoans>): boolean {
    const frame = checked.frameRow(key);
    const op = checked.body.rows.operations.at(frame.point).operation;
    if (!deliveries(checked, frame) || !backing(checked, frame, key, loans)) {
        return false;
    }
    const outstanding = frame.outstanding;
    const ready = frame.ready;
    if (is<Yield>(op)) {
        const item = op.value;
        if (ready === null || outstanding !== null || (is<Id<Slot>>(item) && !item.same(ready))) {
            return false;
        }
        return closeWork(checked, frame, ready, true);
    }
    if (ready !== null) {
        return false;
    }
    if (is<Initial>(op)) {
        return outstanding === null;
    }
    if (outstanding === null || !closeWork(checked, frame, outstanding, false)) {
        return false;
    }
    if (is<Advance>(op)) {
        return op.source.same(outstanding);
    }
    if (!is<Await>(op)) {
        return false;
    }
    const task = op.task;
    return is<Id<Slot>>(task) && task.same(outstanding);
}

function sameSite(a: OperationId | ActionId, b: OperationId | ActionId): boolean {
    if (is<Id<Action>>(a)) {
        return is<Id<Action>>(b) && a.same(b);
    }
    return is<Id<OperationRow>>(b) && a.same(b);
}
function sameSubject(a: Subject, b: Subject): boolean {
    if (is<Id<Place>>(a)) {
        return is<Id<Place>>(b) && a.same(b);
    }
    if (is<Id<Slot>>(a)) {
        return is<Id<Slot>>(b) && a.same(b);
    }
    return is<Id<Constant>>(b) && a.same(b);
}

function sameRecipient(a: Recipient, b: Recipient): boolean {
    if (is<None>(a)) {
        return is<None>(b);
    }
    if (is<Callee>(a)) {
        return is<Callee>(b);
    }
    if (is<Thread>(a)) {
        return is<Thread>(b);
    }
    if (is<Id<Place>>(a)) {
        return is<Id<Place>>(b) && a.same(b);
    }
    return is<Id<Slot>>(b) && a.same(b);
}

function ordered(checked: Verified, site: OperationId | ActionId): boolean {
    const facts: borrow<Facts> = checked.facts;
    const uses = checked.uses(site);
    const expected = is<Id<Action>>(site)
        ? orderedActionUses(checked.body, facts, site)
        : orderedUses(checked.body, site);
    if (uses.count !== rowCount(expected)) {
        return false;
    }
    for (let i: uint32 = 0; i < uses.count; i += 1) {
        const id = facts.pool.at(uses, i);
        if (id.position >= facts.uses.count()) {
            return false;
        }
        const use = facts.uses.at(id);
        const operand = rowAt(expected, i);
        if (use.order !== i || !sameSite(use.site, site)) {
            return false;
        }
        if (!use.action.same(operand.action) || !sameSubject(use.subject, operand.subject)) {
            return false;
        }
        if (!use.access.same(operand.access) || !sameRecipient(use.recipient, operand.recipient)) {
            return false;
        }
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
        if (is<Id<Action>>(at) ? at.position >= facts.actions.count() : at.position >= facts.starts.count()) {
            return false;
        }
        if (change.flag.position >= facts.flags.count()) {
            return false;
        }
        const cut = is<Id<Action>>(at) ? facts.starts.count() + at.position : at.position;
        const value: uint32 = change.value ? 1 : 0;
        const old = written.insert(cut, change.flag.position, value);
        if (old !== null && old !== value) {
            return false;
        }
        const guard = change.unless;
        if (guard === null) {
            continue;
        }
        if (guard.position >= facts.flags.count()) {
            return false;
        }
        guarded.insert(cut, change.flag.position, 1);
        read.insert(cut, guard.position, 1);
        if (guarded.lookup(cut, guard.position) !== null || read.lookup(cut, change.flag.position) !== null) {
            return false;
        }
    }
    return true;
}

function delivers(checked: Verified, route: Route, to: Caller): boolean {
    const reason = route.reason;
    const result = to.result;
    const declared = checked.body.result;
    if (is<Void>(result)) {
        return declared === null && (is<Normal>(reason) || (is<Returning>(reason) && is<Void>(reason.result)));
    }
    if (
        !is<Returning>(reason) ||
        declared === null ||
        !declared.type.same(result.type) ||
        !declared.content.same(result.mode)
    ) {
        return false;
    }
    const value = reason.result;
    return (
        is<Value>(value) && value.type.same(result.type) && value.slot.same(result.slot) && value.mode.same(result.mode)
    );
}

function sameBlock(a: Block, b: Block): boolean {
    return a.first === b.first && a.count === b.count;
}

// Block occurrence identity is independent of the slice. In particular,
// two empty children can have equal slices and different destinations.
export class Blocks {
    loops: Uint32Vector;
    scope: Uint32Vector;
    outer: Uint32Vector;
    parent: Uint32Vector;
    arm: Uint32Vector;
    enclosing: Uint32Vector;
    sibling: Uint32Vector;

    constructor(blocks: uint32, operations: uint32, loops: uint32, scopes: uint32) {
        this.loops = zeros(loops);
        this.scope = zeros(blocks);
        this.outer = zeros(scopes);
        this.parent = zeros(blocks);
        this.arm = zeros(blocks);
        this.enclosing = zeros(operations);
        this.sibling = zeros(operations);
    }

    check(this: mut<Blocks>, checked: Verified): boolean {
        const facts: borrow<Facts> = checked.facts;
        const rows: borrow<BodyRows> = checked.body.rows;
        let walk = new BlockWalk(checked.body);
        let next: uint32 = 0;
        while (walk.more()) {
            const child = walk.next(checked.body);
            const block = child.block;
            if (next >= facts.blocks.count() || !sameBlock(block, facts.blocks.at(new Id<Block>(next)))) {
                return false;
            }
            let scope = rootScope().position;
            if (child.owner !== 0) {
                const owner = child.owner - 1;
                const parent = rows.operations.at(new Id<OperationRow>(owner)).operation;
                this.parent.replace(next, owner);
                if (is<Loop>(parent)) {
                    this.loops.replace(parent.mark.position, this.enclosing.at(owner));
                }
                this.arm.replace(next, child.ordinal);
                const outside = this.scope.at(this.enclosing.at(owner));
                scope = is<Scope>(parent) ? parent.mark.position : outside;
                if (is<Scope>(parent)) {
                    this.outer.replace(scope, outside);
                }
            }
            this.scope.replace(next, scope);
            for (let j: uint32 = 0; j < block.count; j += 1) {
                const id = rows.operation(block, j);
                this.enclosing.replace(id.position, next);
                if (j + 1 < block.count) {
                    this.sibling.replace(id.position, rows.operation(block, j + 1).position + 1);
                }
            }
            next += 1;
        }
        return next === facts.blocks.count();
    }
}

function scopeOf(blocks: Blocks, op: OperationId): uint32 {
    return blocks.scope.at(blocks.enclosing.at(op.position));
}

// Zero denotes delivery beyond the root. Every other number is one
// plus the scope still active on arrival, before a child is entered.
function retainedScope(code: Verified, blocks: Blocks, to: Destination): uint32 {
    if (is<Completed>(to)) {
        return scopeOf(blocks, to.operation) + 1;
    }
    if (is<Next>(to)) {
        return scopeOf(blocks, to.operation) + 1;
    }
    if (is<Finalizer>(to)) {
        return scopeOf(blocks, code.waiting(to.waiting).protect) + 1;
    }
    if (is<ResumeWaiting>(to)) {
        return scopeOf(blocks, code.waiting(to.waiting).protect) + 1;
    }
    if (is<Handler>(to)) {
        return scopeOf(blocks, to.protect) + 1;
    }
    if (is<AfterLoop>(to)) {
        return blocks.scope.at(blocks.loops.at(to.loop.position)) + 1;
    }
    if (is<LoopBody>(to)) {
        return blocks.scope.at(blocks.loops.at(to.loop.position)) + 1;
    }
    if (is<LoopStep>(to)) {
        return blocks.scope.at(blocks.loops.at(to.loop.position)) + 1;
    }
    return 0;
}

function sameAction(a: ActionId | null, b: ActionId | null): boolean {
    return a === null ? b === null : b !== null && a.same(b);
}

function holding(code: Verified, site: Edge, first: ActionId): boolean {
    const op = code.body.row(site.operation).operation;
    const work = code.action(first).work;
    if (!is<RunEnd>(work)) {
        return false;
    }
    const release = code.release(work.step);
    if (is<Yield>(op)) {
        return is<IfReady>(release.when);
    }
    const slot: Taken | null = is<Await>(op) ? op.task : is<Advance>(op) ? op.source : null;
    return is<Id<Slot>>(slot) && sameSlot(wholeSlot(code.body.rows, release.place), slot);
}

class Intervals {
    private readonly code: borrow<Verified, code>;
    private readonly blocks: borrow<Blocks, blocks>;
    private readonly closings: borrow<Uint32Vector, closings>;
    private scope: uint32;
    private cursor: uint32;
    private next: ActionId | null;

    constructor(code: Verified, blocks: Blocks, closings: Uint32Vector) {
        this.code = code;
        this.blocks = blocks;
        this.closings = closings;
        this.scope = 0;
        this.cursor = 0;
        this.next = null;
    }

    // A failed old end still owes Install. Its suffix before that store
    // belongs to the write, which may name a place in an enclosing scope.
    private failed(this: mut<Intervals>, action: ActionId): boolean {
        const work = this.code.action(action).work;
        if (is<EndRemaining>(work)) {
            const live = this.code.remaining(work.parts).live;
            if (!is<Range>(live)) {
                return false;
            }
            this.scope = scopeOf(this.blocks, live.bounds) + 1;
            return true;
        }
        this.scope = this.closings.at(action.position);
        if (this.scope !== 0) {
            return true;
        }
        this.scope = this.code.action(action).scope.position + 1;
        let at = this.next;
        let left = this.code.actionCount();
        while (at !== null) {
            if (left === 0) {
                return false;
            }
            left -= 1;
            const row = this.code.action(at);
            const step = row.work;
            if (is<Install>(step)) {
                this.scope = scopeOf(this.blocks, step.write) + 1;
                this.next = row.then;
                return true;
            }
            at = row.then;
        }
        return true;
    }

    private cross(this: mut<Intervals>, id: StartId, stop: uint32): boolean {
        const rows = this.code.exits(id);
        let left = this.code.actionCount();
        while (this.scope !== stop) {
            if (this.scope === 0 || this.cursor >= rows.count) {
                return false;
            }
            const exit = this.code.at(rows, this.cursor);
            if (exit.position >= this.code.facts.exits.count()) {
                return false;
            }
            const row = this.code.exit(exit);
            if (!row.start.same(id) || row.scope.position + 1 !== this.scope || !sameAction(row.first, this.next)) {
                return false;
            }
            let next = this.next;
            while (next !== null) {
                if (left === 0 || next.position >= this.code.actionCount()) {
                    return false;
                }
                const action = this.code.action(next);
                if (!action.scope.same(row.scope)) {
                    break;
                }
                left -= 1;
                next = action.then;
            }
            if (!sameAction(row.after, next)) {
                return false;
            }
            this.next = next;
            this.scope = this.scope === 1 ? 0 : this.blocks.outer.at(this.scope - 1) + 1;
            this.cursor += 1;
        }
        return this.next === null;
    }

    check(this: mut<Intervals>, id: StartId): boolean {
        const rows = this.code.exits(id);
        if (!fits(rows.first, rows.count, this.code.facts.pool.count())) {
            return false;
        }
        const answer = this.code.answer(id);
        if (!is<Possible>(answer)) {
            return rows.count === 0;
        }
        const site = this.code.start(id).site;
        let route = answer.route;
        const first = this.code.route(route).first;
        this.next = first;
        this.cursor = 0;
        if (is<Edge>(site)) {
            const way = site.way;
            if (way.same(wayYes) || way.same(wayNo) || way.same(wayEnded)) {
                return rows.count === 0 && first === null;
            }
            this.scope = scopeOf(this.blocks, site.operation) + 1;
            if (way.same(wayClosed) && first !== null && holding(this.code, site, first)) {
                this.next = this.code.action(first).then;
            }
        } else if (is<Empty>(site)) {
            this.scope = this.blocks.scope.at(site.block.position) + 1;
        } else if (is<FailedEnd>(site)) {
            if (!this.failed(site.action)) {
                return false;
            }
        } else {
            return rows.count === 0;
        }
        let limit = this.code.facts.routes.count();
        while (limit !== 0) {
            const to = this.code.route(route).to;
            const stop = retainedScope(this.code, this.blocks, to);
            if (!this.cross(id, stop)) {
                return false;
            }
            if (!is<ResumeWaiting>(to)) {
                return this.cursor === rows.count;
            }
            route = this.code.waiting(to.waiting).resume;
            this.next = this.code.route(route).first;
            limit -= 1;
        }
        return false;
    }
}

export function validIntervals(code: Verified, blocks: Blocks): boolean {
    let closings = zeros(code.actionCount());
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        const site = code.start(id).site;
        if (!is<Edge>(site) || !site.way.same(wayClosed)) {
            continue;
        }
        const answer = code.answer(id);
        if (!is<Possible>(answer)) {
            continue;
        }
        const first = code.route(answer.route).first;
        if (first !== null && holding(code, site, first)) {
            closings.replace(first.position, scopeOf(blocks, site.operation) + 1);
        }
    }
    let check = new Intervals(code, blocks, closings);
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        if (!check.check(new Id<Start>(i))) {
            return false;
        }
    }
    return true;
}

// A caller may need the result projection on a later resume. It must identify a real producer.
function validGrants(code: Verified): boolean {
    for (let i: uint32 = 0; i < code.supportCount(); i += 1) {
        const grant = code.support(new Id<Support>(i)).grant;
        if (grant === null) {
            continue;
        }
        if (grant.position >= code.body.operationCount() || !code.reached(grant)) {
            return false;
        }
        const operation = code.body.row(grant).operation;
        if (is<Call>(operation)) {
            if (operation.result === null) {
                return false;
            }
        } else if (!is<Borrow | Pin>(operation)) {
            return false;
        }
    }
    return true;
}

export function validEvidence(checked: Verified): boolean {
    if (!validChanges(checked.facts) || !validGrants(checked)) {
        return false;
    }
    let loans = new SavedLoans();
    // ordered checks both site and ordinal, so no two positions can claim the same row.
    let claimed: uint32 = 0;
    const facts: borrow<Facts> = checked.facts;
    for (let i: uint32 = 0; i < facts.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        if (checked.fails(id) && checked.body.error === null) {
            return false;
        }
        claimed += checked.uses(id).count;
        if (claimed > facts.uses.count() || !ordered(checked, id) || !loans.expect(checked, id)) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < facts.actions.count(); i += 1) {
        const id = new Id<Action>(i);
        claimed += checked.uses(id).count;
        if (claimed > facts.uses.count() || !ordered(checked, id)) {
            return false;
        }
    }
    if (claimed !== facts.uses.count()) {
        return false;
    }
    for (let i: uint32 = 0; i < facts.starts.count(); i += 1) {
        const id = new Id<Start>(i);
        const answer = checked.answer(id);
        if (!is<Possible>(answer)) {
            continue;
        }
        const start = facts.starts.at(id);
        const route = facts.routes.at(answer.route);
        const to = route.to;
        if (is<Caller>(to) && !delivers(checked, route, to)) {
            return false;
        }
        // A pending return can have a different type when the finalizer
        // always replaces it. Check the delivery only on a real resume.
        if (is<ResumeWaiting>(to)) {
            if (!sameWaiting(start.waiting, to.waiting)) {
                return false;
            }
            const saved = facts.routes.at(facts.waiting.at(to.waiting).resume);
            if (is<Caller>(saved.to) && !delivers(checked, saved, saved.to)) {
                return false;
            }
        }
        if (is<Paused>(to)) {
            const frame = facts.frames.at(to.frame);
            if (!is<Suspend>(start.site) || !frame.point.same(to.point) || !sameWaiting(frame.waiting, start.waiting)) {
                return false;
            }
            if (!validFrame(checked, to.frame, loans)) {
                return false;
            }
        }
    }
    return loans.complete(facts);
}
