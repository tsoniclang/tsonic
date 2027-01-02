import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { wholeSlot } from "../../../core/bodies/fillers.js";
import { Edge, wayCompleted } from "../../../core/bodies/edge.js";
import {
    Action,
    type ActionId,
    AfterLoop,
    Completed,
    Empty,
    FailedEnd,
    Finalizer,
    First,
    Handler,
    Install,
    LoopBody,
    LoopStep,
    Next,
    Possible,
    Replace,
    ResumeWaiting,
    Route,
    RunEnd,
    Select,
    Shorten,
    Start,
    Suspend,
    type SupportId,
    type Support,
} from "../../../core/bodies/release.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import { Use, slotOf, useChange, useTake, useRead, usePut, type Verified } from "../../../core/bodies/verified.js";
import { suspends } from "../../../core/bodies/walk.js";
import { Call } from "../../../core/operations/call.js";
import { Choose, Loop, Protect, Scope } from "../../../core/operations/control.js";
import { type OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Borrow, Copy, Write } from "../../../core/operations/transfer.js";
import type { Block } from "../../../core/storage/block.js";
import { Cleanup, laidOut } from "../../../core/storage/layout.js";
import { roleImplicitCopy } from "../../../core/storage/origin.js";
import {
    ArmStep,
    TargetStep,
    selector,
    ElementStep,
    FieldStep,
    SharedStep,
    Place,
    type PlaceId,
} from "../../../core/storage/place.js";
import { InputSlot, isTemporary, CaptureSlot, Slot, type SlotId } from "../../../core/storage/slot.js";
import {
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../../platform/list.js";
import { kindBoolean, kindChar, kindUnion } from "../../../types/domains/domains.js";
import { type Outline, Spot } from "../../rows/outline.js";
import type { Program } from "../../rows/program.js";
import { Conditional } from "../../../core/bodies/expressions.js";
import type { Child } from "../../../core/bodies/links.js";
import { ExpressionRef } from "../../../core/bodies/structure.js";
import { ChoiceSources, type DeclarationLoans, installedSlot, moduleField, Readers, readHolder } from "./sources.js";

// Index incoming edges. The operation itself denotes acquisition, never
// completion of a compound operation or successful replacement of a value.
class Continuations {
    private readonly completed: uint32;
    private readonly blocks: uint32;
    readonly actions: uint32;
    private readonly routes: uint32;
    readonly starts: uint32;
    private incoming: Uint32Vector;
    private previous: Uint32Vector;
    private origins: Uint32Vector;

    constructor(code: Verified, outline: Outline) {
        const allOperations = code.body.operationCount();
        this.completed = allOperations;
        this.blocks = this.completed + this.completed;
        this.actions = this.blocks + outline.count();
        this.routes = this.actions + code.actionCount();
        this.starts = this.routes + code.routeCount();
        this.incoming = zeros(this.starts + code.startCount());
        this.previous = new Uint32Vector(0xffff_ffff);
        this.origins = new Uint32Vector(0xffff_ffff);
        const blocks = this.blocks;
        const routes = this.routes;
        let loops = zeros(code.body.loopCount());
        let handlers = zeros(this.completed);
        let last = zeros(this.completed);
        for (let b: uint32 = 0; b < outline.count(); b += 1) {
            if (outline.size(b) !== 0) {
                this.edge(blocks + b, outline.operation(code.body, new Spot(b, 0)).position);
            }
            const owner = outline.owner(b);
            if (owner === 0) {
                continue;
            }
            const parent = owner - 1;
            const op = code.body.row(new Id<OperationRow>(parent)).operation;
            if (is<Loop>(op)) {
                loops.replace(op.mark.position, parent);
            }
            if (outline.inside(new Id<OperationRow>(parent)) === b) {
                if (is<Loop | Scope | Protect>(op)) {
                    this.edge(parent, blocks + b);
                }
            } else if (is<Protect>(op) && op.handler !== null && handlers.at(parent) === 0) {
                handlers.replace(parent, b);
            }
            last.replace(parent, b);
        }
        this.departures(code);
        for (let i: uint32 = 0; i < code.routeCount(); i += 1) {
            const route = code.route(new Id<Route>(i));
            const to = route.to;
            let end: uint32 | null = null;
            if (is<Next>(to)) {
                end = to.operation.position;
            } else if (is<First>(to)) {
                end = this.blocks + to.block.position;
            } else if (is<Completed>(to)) {
                end = this.completed + to.operation.position;
            } else if (is<LoopBody>(to)) {
                end = this.blocks + outline.inside(new Id<OperationRow>(loops.at(to.loop.position)));
            } else if (is<LoopStep>(to)) {
                end = this.blocks + last.at(loops.at(to.loop.position));
            } else if (is<AfterLoop>(to)) {
                end = this.completed + loops.at(to.loop.position);
            } else if (is<Handler>(to)) {
                end = this.blocks + handlers.at(to.protect.position);
            } else if (is<Finalizer>(to)) {
                end = this.blocks + last.at(code.waiting(to.waiting).protect.position);
            } else if (is<ResumeWaiting>(to)) {
                end = this.routes + code.waiting(to.waiting).resume.position;
            }
            this.sequence(code, routes + i, route.first, end);
        }
    }

    private edge(this: mut<Continuations>, from: uint32, to: uint32): void {
        this.previous.append(this.incoming.at(to));
        this.origins.append(from);
        this.incoming.replace(to, this.origins.count());
    }

    private departures(this: mut<Continuations>, code: Verified): void {
        const routes = this.routes;
        const actions = this.actions;
        const blocks = this.blocks;
        for (let i: uint32 = 0; i < code.startCount(); i += 1) {
            const id = new Id<Start>(i);
            const answer = code.answer(id);
            if (!is<Possible>(answer)) {
                continue;
            }
            const site = code.start(id).site;
            const via = this.starts + i;
            this.edge(via, routes + answer.route.position);
            if (is<Edge>(site)) {
                const op = code.body.row(site.operation).operation;
                const done = site.way.same(wayCompleted) && is<Scope | Loop | Choose | Protect | Write>(op);
                const base: uint32 = done ? this.completed : 0;
                this.edge(base + site.operation.position, via);
            } else if (is<Empty>(site)) {
                this.edge(blocks + site.block.position, via);
            } else if (is<Replace>(site)) {
                this.edge(site.write.position, via);
            } else if (is<Shorten>(site)) {
                this.edge(site.call.position, via);
            } else if (is<Suspend>(site)) {
                this.edge(site.operation.position, via);
            } else if (is<FailedEnd>(site)) {
                this.edge(actions + site.action.position, via);
            }
        }
    }

    // Both flag arms rejoin the tail. A failed end takes its own departure.
    private sequence(
        this: mut<Continuations>,
        code: Verified,
        start: uint32,
        first: ActionId | null,
        end: uint32 | null,
    ): void {
        const actions = this.actions;
        const routes = this.routes;
        const entry = first === null ? end : actions + first.position;
        if (entry !== null) {
            this.edge(start, entry);
        }
        let id = first;
        while (id !== null) {
            const here = actions + id.position;
            const action = code.action(id);
            const work = action.work;
            const failed = action.failure;
            if (is<Possible>(failed)) {
                this.edge(here, routes + failed.route.position);
            }
            const tail = action.then;
            const join = tail === null ? end : actions + tail.position;
            if (is<Select>(work)) {
                this.sequence(code, here, work.yes, join);
                this.sequence(code, here, work.no, join);
            } else if (join !== null) {
                this.edge(here, join);
            }
            id = tail;
        }
    }

    size(): uint32 {
        return this.incoming.count();
    }
    first(node: uint32): uint32 {
        return this.incoming.at(node);
    }
    next(edge: uint32): uint32 {
        return this.previous.at(edge - 1);
    }
    from(edge: uint32): uint32 {
        return this.origins.at(edge - 1);
    }
}

// Each event belongs to a single root. A null path denotes the whole slot.
// Store the acquisition itself as a read, so a back edge counts it even
// when that is the only syntactic occurrence of the place.
class Requirement implements ImplicitlyCopyable {
    readonly node: uint32;
    readonly path: PlaceId | null;
    readonly install: boolean;
    readonly previous: uint32;
    constructor(node: uint32, path: PlaceId | null, install: boolean, previous: uint32) {
        this.node = node;
        this.path = path;
        this.install = install;
        this.previous = previous;
    }
}

export class DelayedReads {
    readonly declarations: DeclarationLoans | null;
    readonly handoffs: Uint32Vector | null;

    constructor(declarations: owned<DeclarationLoans | null>, handoffs: owned<Uint32Vector | null>) {
        this.declarations = move(declarations);
        this.handoffs = move(handoffs);
    }
}

class Requirements {
    private heads: Uint32Vector;
    private rows: List<Requirement>;
    private seen: Uint32Vector;
    private pending: Uint32Vector;

    constructor(code: Verified, graph: Continuations, points: PointUses, direct: Uint32Vector, reads: DelayedReads) {
        const lent: borrow<DeclarationLoans | null> = reads.declarations;
        const handoffs: borrow<Uint32Vector | null> = reads.handoffs;
        this.heads = zeros(code.body.slotCount());
        this.seen = zeros(lent === null ? 0 : code.body.slotCount());
        this.pending = new Uint32Vector(code.body.slotCount());
        this.rows = createList<Requirement>();
        for (let i: uint32 = 0; i < code.useCount(); i += 1) {
            const use = code.use(new Id<Use>(i));
            const site = use.site;
            if (!is<Id<OperationRow>>(site)) {
                const work = code.action(site).work;
                if (is<RunEnd>(work) && code.release(work.step).plain) {
                    continue;
                }
            }
            const node = is<Id<OperationRow>>(site) ? site.position : graph.actions + site.position;
            if (use.action.same(usePut)) {
                // The write can still fail. Its Install below is the only
                // point where the previous occupant ceases to exist.
                if (
                    is<Id<OperationRow>>(site) &&
                    !is<Write>(code.body.row(site).operation) &&
                    is<Id<Slot>>(use.subject)
                ) {
                    this.add(use.subject, node, null, true);
                }
            } else {
                this.read(code, use, node);
                // The original proof has a copy here. Make the extended read
                // of its source visible to the same continuation analysis.
                if (lent !== null) {
                    const needed = points.supporting(new Id<Use>(i));
                    for (let j: uint32 = 0; j < needed.count(); j += 1) {
                        const slot = needed.at(j);
                        this.declaration(code, lent, slot, node);
                        for (let k: uint32 = 0; k < use.until.count; k += 1) {
                            this.declaration(code, lent, slot, graph.starts + code.at(use.until, k).position);
                        }
                    }
                }
            }
            for (let j: uint32 = 0; j < use.until.count; j += 1) {
                this.read(code, use, graph.starts + code.at(use.until, j).position);
            }
        }
        for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
            const work = code.action(new Id<Action>(i)).work;
            if (is<Install>(work)) {
                const place = points.destination(work.place);
                const root = code.body.place(place).root;
                if (is<Id<Slot>>(root)) {
                    this.add(root, graph.actions + i, place, true);
                }
            }
        }
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const through = direct.at(id.position);
            const delayed: uint32 = handoffs === null ? 0 : handoffs.at(id.position);
            const op = code.body.row(id).operation;
            if (is<Copy>(op) && (through !== 0 || delayed !== 0)) {
                const end = (delayed !== 0 ? delayed : through) - 1;
                // A direct read of owned storage has no supporting grant.
                // Its exact path must still survive every later argument.
                this.place(code, op.place, end);
                const uses = code.uses(id);
                for (let i: uint32 = 0; i < uses.count; i += 1) {
                    const key = code.at(uses, i);
                    const read = code.use(key);
                    if (!read.action.same(useRead) || (read.support.count === 0 && lent === null)) {
                        continue;
                    }
                    const needed = points.supporting(key);
                    for (let j: uint32 = 0; j < needed.count(); j += 1) {
                        const slot = needed.at(j);
                        if (read.support.count !== 0) {
                            this.add(slot, end, null, false);
                        }
                        if (lent !== null) {
                            this.declaration(code, lent, slot, end);
                        }
                    }
                }
            }
            const live = code.live(id);
            for (let i: uint32 = 0; i < live.count; i += 1) {
                const saved = code.livePlace(code.at(live, i));
                this.place(code, saved.place, id.position);
                for (let j: uint32 = 0; j < saved.supports.count; j += 1) {
                    this.support(code, code.at(saved.supports, j), id.position);
                }
                for (let j: uint32 = 0; j < saved.indices.count; j += 1) {
                    this.add(code.at(saved.indices, j), id.position, null, false);
                }
            }
        }
    }

    // Two alternatives may themselves borrow the same earlier declaration.
    private enqueue(this: mut<Requirements>, lent: DeclarationLoans, slot: SlotId, node: uint32): void {
        if (lent.first(slot) !== 0 && this.seen.at(slot.position) !== node + 1) {
            this.seen.replace(slot.position, node + 1);
            this.pending.append(slot.position);
        }
    }

    private declaration(
        this: mut<Requirements>,
        code: Verified,
        lent: DeclarationLoans,
        slot: SlotId,
        node: uint32,
    ): void {
        this.enqueue(lent, slot, node);
        while (this.pending.count() !== 0) {
            const at = new Id<Slot>(this.pending.pop());
            for (let i = lent.first(at); i !== 0; i = lent.next(i)) {
                const place = new Id<Place>(lent.place(i));
                this.place(code, place, node);
                const root = code.body.place(place).root;
                if (is<Id<Slot>>(root)) {
                    this.enqueue(lent, root, node);
                }
            }
        }
    }

    private add(this: mut<Requirements>, slot: SlotId, node: uint32, path: PlaceId | null, install: boolean): void {
        appendRow(this.rows, new Requirement(node, path, install, this.heads.at(slot.position)));
        this.heads.replace(slot.position, rowCount(this.rows));
    }

    private place(this: mut<Requirements>, code: Verified, path: PlaceId, node: uint32): void {
        const place = code.body.place(path);
        const root = place.root;
        if (is<Id<Slot>>(root)) {
            this.add(root, node, path, false);
        }
        for (let i: uint32 = 0; i < place.steps.count; i += 1) {
            const index = selector(code.body.step(code.body.at(place.steps, i)));
            if (index !== null) {
                this.add(index, node, null, false);
            }
        }
    }

    private support(this: mut<Requirements>, code: Verified, first: SupportId, node: uint32): void {
        let id: SupportId | null = first;
        while (id !== null) {
            const support = code.support(id);
            this.place(code, support.at, node);
            this.place(code, support.backing, node);
            id = support.parent;
        }
    }

    private read(this: mut<Requirements>, code: Verified, use: Use, node: uint32): void {
        const subject = use.subject;
        if (is<Id<Slot>>(subject)) {
            this.add(subject, node, null, false);
        } else if (is<Id<Place>>(subject)) {
            this.place(code, subject, node);
        }
        for (let i: uint32 = 0; i < use.support.count; i += 1) {
            this.support(code, code.at(use.support, i), node);
        }
    }

    first(slot: SlotId): uint32 {
        return this.heads.at(slot.position);
    }
    at(index: uint32): Requirement {
        return rowAt(this.rows, index - 1);
    }
}

// Both paths have the same root. Null means disjoint. On overlap,
// true means that installing path replaces the entire candidate.
// A payload shares its union's discriminant and storage. Only an
// installation of the complete union can cut off its old demand.
function covers(code: Verified, candidate: Place, path: PlaceId | null, install: boolean): boolean | null {
    if (path === null) {
        return true;
    }
    const other = code.body.place(path);
    for (let i: uint32 = 0; i < other.steps.count; i += 1) {
        if (i === candidate.steps.count) {
            return false;
        }
        const step = code.body.step(code.body.at(other.steps, i));
        const held = code.body.step(code.body.at(candidate.steps, i));
        if (is<ArmStep>(held)) {
            return !install && is<ArmStep>(step) && held.type.same(step.type) && i + 1 === other.steps.count;
        }
        if (!is<FieldStep>(step) || !is<FieldStep>(held)) {
            return false;
        }
        if (held.position !== step.position) {
            return null;
        }
    }
    return true;
}

class Demand {
    private before: Uint32Vector;
    private after: Uint32Vector;
    private installed: Uint32Vector;
    private pending: Uint32Vector;
    private epoch: uint32;

    constructor(size: uint32) {
        this.before = zeros(size);
        this.after = zeros(size);
        this.installed = zeros(size);
        this.pending = new Uint32Vector(size);
        this.epoch = 0;
    }

    private require(this: mut<Demand>, node: uint32): void {
        if (this.before.at(node) !== this.epoch) {
            this.before.replace(node, this.epoch);
            this.pending.append(node);
        }
    }

    solve(this: mut<Demand>, code: Verified, graph: Continuations, needs: Requirements, place: Place): void {
        this.epoch += 1;
        const root = place.root;
        if (!is<Id<Slot>>(root)) {
            return;
        }
        let index = needs.first(root);
        while (index !== 0) {
            const need = needs.at(index);
            const whole = covers(code, place, need.path, need.install);
            if (whole !== null) {
                if (need.install && whole) {
                    this.installed.replace(need.node, this.epoch);
                } else {
                    this.require(need.node);
                }
            }
            index = need.previous;
        }
        while (this.pending.count() !== 0) {
            const node = this.pending.pop();
            for (let link = graph.first(node); link !== 0; link = graph.next(link)) {
                const from = graph.from(link);
                this.after.replace(from, this.epoch);
                if (this.installed.at(from) !== this.epoch) {
                    this.require(from);
                }
            }
        }
    }

    later(id: OperationId): boolean {
        return this.after.at(id.position) === this.epoch;
    }
}

function implicit(program: Program, code: Verified, id: OperationId, op: Copy): boolean {
    if (!code.body.row(id).origin.role.same(roleImplicitCopy)) {
        return false;
    }
    const type = code.body.place(op.place).type;
    const kind = program.types.kind(type);
    // A composed open value has no closed layout. Its verified copy
    // remains valid even when there is no proof that it can be elided.
    return (
        !kind.numeric() &&
        !kind.same(kindBoolean) &&
        !kind.same(kindChar) &&
        (!program.types.open(type) || !laidOut(kind)) &&
        program.implicit(type)
    );
}

function independent(program: Program, code: Verified, place: Place): boolean {
    const root = place.root;
    if (!is<Id<Slot>>(root)) {
        return false;
    }
    const slot = code.body.slot(root);
    if (
        !slot.content.owned() ||
        is<CaptureSlot>(slot.role) ||
        (program.types.open(slot.type) && laidOut(program.types.kind(slot.type))) ||
        is<Cleanup>(program.cleanup(slot.type))
    ) {
        return false;
    }
    let owner = slot.type;
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        if (program.types.open(owner) || program.rows.shared(owner)) {
            return false;
        }
        const step = code.body.step(code.body.at(place.steps, i));
        if (is<ArmStep>(step)) {
            if (i + 1 !== place.steps.count || !program.types.kind(owner).same(kindUnion)) {
                return false;
            }
            for (let j: uint32 = 0; j < program.types.alternativeCount(owner); j += 1) {
                if (program.types.alternative(owner, j).same(step.type)) {
                    return true;
                }
            }
            return false;
        }
        if (!is<FieldStep>(step)) {
            return false;
        }
        owner = step.type;
    }
    return true;
}

// A borrowed choice still evaluates one arm. Prove every possible
// acquisition against the same handoff before recording any permission.
function choiceReads(
    program: Program,
    code: Verified,
    points: PointUses,
    outline: Outline,
    sites: Readers,
): Uint32Vector {
    let through = zeros(code.body.operationCount());
    const tree = code.body.structure();
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const item = rowAt(tree.expressions, i);
        if (!is<Conditional<Child>>(item.kind)) {
            continue;
        }
        const slot = installedSlot(code, points, item.kind.installs.yes);
        if (slot === null) {
            continue;
        }
        const direct = sites.direct.at(slot.position);
        const end = direct !== 0 ? direct : sites.choices.at(slot.position);
        if (end === 0) {
            continue;
        }
        const handoff = new Id<OperationRow>(end - 1);
        const sources = new ChoiceSources(code, points, new ExpressionRef(tree.owner, i), slot);
        let valid = sources.copies.count() !== 0;
        for (let j: uint32 = 0; valid && j < sources.installs.count(); j += 1) {
            const op = code.body.row(new Id<OperationRow>(sources.installs.at(j))).operation;
            valid = is<Write>(op) && is<Id<Slot>>(op.value) && sites.counts.at(op.value.position) === 1;
        }
        for (let j: uint32 = 0; valid && j < sources.copies.count(); j += 1) {
            const id = new Id<OperationRow>(sources.copies.at(j));
            const op = code.body.row(id).operation;
            if (!is<Copy>(op) || !implicit(program, code, id, op)) {
                valid = false;
                break;
            }
            const root = code.body.place(op.place).root;
            valid =
                !(is<Id<Slot>>(root) && isTemporary(code.body.slot(root))) &&
                stableRead(code, outline, id, handoff, points);
        }
        if (valid) {
            for (let j: uint32 = 0; j < sources.copies.count(); j += 1) {
                through.replace(sources.copies.at(j), end);
            }
            for (let j: uint32 = 0; j < sources.installs.count(); j += 1) {
                through.replace(sources.installs.at(j), end);
            }
        }
    }
    return move(through);
}

// Solve once per distinct fixed path, even when every load has a
// separate proof place. Keep the other paths for the next pass.
function decide(
    code: Verified,
    demand: Demand,
    first: uint32,
    links: mut<Uint32Vector>,
    moved: mut<Uint32Vector>,
): uint32 {
    const head = code.body.row(new Id<OperationRow>(first - 1)).operation;
    if (!is<Copy>(head)) {
        return 0;
    }
    const place = code.body.place(head.place);
    let next: uint32 = 0;
    let here = first;
    while (here !== 0) {
        const id = new Id<OperationRow>(here - 1);
        const op = code.body.row(id).operation;
        const tail = links.at(id.position);
        if (
            is<Copy>(op) &&
            code.body.place(op.place).steps.count === place.steps.count &&
            (covers(code, place, op.place, false) ?? false)
        ) {
            if (!demand.later(id)) {
                moved.replace(id.position, 1);
            }
        } else {
            links.replace(id.position, next);
            next = here;
        }
        here = tail;
    }
    return next;
}

export class Transfers {
    readonly code: borrow<Verified, code>;
    private readonly moved: Uint32Vector;
    private readonly through: Uint32Vector;

    constructor(program: Program, code: Verified, outline: Outline, points: PointUses, delayed: DelayedReads) {
        this.code = code;
        const allOperations = code.body.operationCount();
        let moved = zeros(allOperations);
        let through = new Uint32Vector(allOperations);
        let candidates = new Uint32Vector(allOperations);
        if (points.valid) {
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const op = code.body.row(id).operation;
                if (is<Copy>(op) && implicit(program, code, id, op)) {
                    candidates.append(id.position);
                }
            }
        }
        if (candidates.count() !== 0) {
            const lent: borrow<DeclarationLoans | null> = delayed.declarations;
            const sites = new Readers(code, lent);
            through = choiceReads(program, code, points, outline, sites);
            let heads = zeros(code.body.slotCount());
            let links = zeros(allOperations);
            let slots = new Uint32Vector(code.body.slotCount());
            for (let i: uint32 = 0; i < candidates.count(); i += 1) {
                const id = new Id<OperationRow>(candidates.at(i));
                const op = code.body.row(id).operation;
                if (!is<Copy>(op) || through.at(id.position) !== 0) {
                    continue;
                }
                const handoff = sites.direct.at(op.result.position);
                if (
                    handoff !== 0 &&
                    isTemporary(code.body.slot(op.result)) &&
                    stableRead(code, outline, id, new Id<OperationRow>(handoff - 1), points)
                ) {
                    through.replace(id.position, handoff);
                    continue;
                }
                const place = code.body.place(op.place);
                const root = place.root;
                if (
                    !is<Id<Slot>>(root) ||
                    (lent !== null && lent.first(root) !== 0) ||
                    !independent(program, code, place)
                ) {
                    continue;
                }
                const old = heads.at(root.position);
                if (old === 0) {
                    slots.append(root.position);
                }
                links.replace(id.position, old);
                heads.replace(root.position, id.position + 1);
            }
            if (slots.count() !== 0) {
                const graph = new Continuations(code, outline);
                const needs = new Requirements(code, graph, points, through, delayed);
                let demand = new Demand(graph.size());
                for (let i: uint32 = 0; i < slots.count(); i += 1) {
                    let first = heads.at(slots.at(i));
                    while (first !== 0) {
                        const op = code.body.row(new Id<OperationRow>(first - 1)).operation;
                        if (!is<Copy>(op)) {
                            break;
                        }
                        demand.solve(code, graph, needs, code.body.place(op.place));
                        first = decide(code, demand, first, links, moved);
                    }
                }
            }
        } else {
            through.extend(allOperations);
        }
        this.moved = move(moved);
        this.through = move(through);
    }

    moves(id: OperationId): boolean {
        return this.moved.at(id.position) !== 0;
    }
    lends(id: OperationId): boolean {
        return this.through.at(id.position) !== 0;
    }
}

// Whether the operation leaves this slot, or what is observed in it, as it is.
export function preserved(code: Verified, slot: SlotId, id: OperationId, observed: PlaceId | null): boolean {
    const op = code.body.row(id).operation;
    const uses = code.uses(id);
    for (let i: uint32 = 0; i < uses.count; i += 1) {
        const use = code.use(code.at(uses, i));
        const transfer = use.action.same(useTake) || use.action.same(usePut);
        const changes = use.action.same(useChange) || use.access.mutable();
        if (changes || transfer) {
            const changed = slotOf(code, use.subject);
            if (changed !== null && changed.same(slot)) {
                const subject = use.subject;
                if (
                    observed === null ||
                    !is<Id<Place>>(subject) ||
                    covers(code, code.body.place(observed), subject, false) !== null
                ) {
                    return false;
                }
            }
        }
        // A read loan can enter or leave its slot without changing its backing.
        const indirect = changes || (transfer && !(use.access.read() && is<Id<Slot>>(use.subject)));
        if (!indirect && !is<Call>(op)) {
            continue;
        }
        for (let j: uint32 = 0; j < use.support.count; j += 1) {
            const first = code.at(use.support, j);
            // A call may receive a change loan inside another input.
            if (!indirect && !code.support(first).access.mutable()) {
                continue;
            }
            let next: SupportId | null = first;
            while (next !== null) {
                const right = code.support(next);
                const backing = slotOf(code, right.backing);
                if (
                    backing !== null &&
                    backing.same(slot) &&
                    (observed === null || covers(code, code.body.place(observed), right.backing, false) !== null)
                ) {
                    return false;
                }
                next = right.parent;
            }
        }
    }
    return true;
}

// The holder is the address we use. The grant certifies its backing,
// which can be further away than the place borrowed from its parent.
function readGrant(code: Verified, right: Support, holder: SlotId): boolean {
    const grant = right.grant;
    if (
        !right.access.read() ||
        !is<Id<Slot>>(code.body.place(right.backing).root) ||
        grant === null ||
        !code.reached(grant)
    ) {
        return false;
    }
    const loan = code.body.row(grant).operation;
    const slot = code.body.slot(holder);
    if (is<Call>(loan)) {
        const result = loan.result;
        if (result === null || (isTemporary(slot) && !holder.same(result))) {
            return false;
        }
        const content = code.body.slot(result).content;
        return content.read() || (content.owned() && slot.content.owned());
    }
    if (!is<Borrow>(loan) || !loan.access.read() || (isTemporary(slot) && !holder.same(loan.result))) {
        return false;
    }
    const parent = right.parent;
    return loan.place.same(right.backing) || (parent !== null && loan.place.same(code.support(parent).at));
}

// Keep all the dependencies of one checked read, even when several
// grants can supply it. A direct input instead protects its own place.
function protectedRoot(code: Verified, from: OperationId, place: PlaceId, points: PointUses): PlaceId | Id<Use> | null {
    const view = code.body.place(place);
    const root = view.root;
    const inputs = code.uses(from);
    let local: Id<Use> | null = null;
    let supported = false;
    let read = false;
    for (let j: uint32 = 0; j < inputs.count; j += 1) {
        const key = code.at(inputs, j);
        const use = code.use(key);
        if (use.support.count === 0) {
            if (use.until.count !== 0) {
                return null;
            }
            continue;
        }
        if (local !== null || !is<Id<Slot>>(root) || !use.action.same(useRead) || !use.access.read()) {
            return null;
        }
        for (let k: uint32 = 0; k < use.support.count; k += 1) {
            const right = code.support(code.at(use.support, k));
            if (!right.at.same(place)) {
                return null;
            }
            const baseSlot = wholeSlot(code.body, right.backing);
            if (baseSlot === null || !baseSlot.same(root)) {
                if (supported || !readGrant(code, right, root)) {
                    return null;
                }
                local = key;
                continue;
            }
            if (
                local !== null ||
                right.parent !== null ||
                right.needsParent ||
                right.through.count !== 0 ||
                use.until.count !== 0
            ) {
                return null;
            }
            supported = true;
            if (right.access.read()) {
                read = true;
            }
        }
    }
    if (local !== null && is<Id<Slot>>(root)) {
        return readHolder(code, root, place) ? local : null;
    }
    if (!is<Id<Slot>>(root)) {
        return place;
    }
    const slot = code.body.slot(root);
    if (slot.content.owned()) {
        return supported ? null : place;
    }
    if (!supported && isTemporary(slot) && slot.content.read()) {
        return moduleField(code, points, from, place) ? place : null;
    }
    if (!is<InputSlot>(slot.role) || view.steps.count === 0 || (!slot.content.read() && !supported)) {
        return null;
    }
    for (let i: uint32 = 0; i < view.steps.count; i += 1) {
        const step = code.body.step(code.body.at(view.steps, i));
        if (i === 0) {
            if (!is<TargetStep>(step)) {
                return null;
            }
        } else if (
            !is<ArmStep | FieldStep | SharedStep>(step) &&
            !(read && is<TargetStep>(step)) &&
            !(supported && is<ElementStep>(step))
        ) {
            return null;
        }
    }
    return place;
}

function placePreserved(code: Verified, place: PlaceId, by: OperationId): boolean {
    const view = code.body.place(place);
    const root = view.root;
    if (is<Id<Slot>>(root) && !preserved(code, root, by, place)) {
        return false;
    }
    for (let k: uint32 = 0; k < view.steps.count; k += 1) {
        const index = selector(code.body.step(code.body.at(view.steps, k)));
        if (index !== null && !preserved(code, index, by, null)) {
            return false;
        }
    }
    return true;
}

// Include the handoff itself. A sibling can have obtained a mutable
// right earlier and activate it only when the call begins.
export function stableRead(
    code: Verified,
    outline: Outline,
    source: OperationId,
    handoff: OperationId,
    points: PointUses,
): boolean {
    const row = code.body.row(source);
    const copy = row.operation;
    if (!is<Copy>(copy) || !row.origin.role.same(roleImplicitCopy)) {
        return false;
    }
    const backing = protectedRoot(code, source, copy.place, points);
    if (backing === null) {
        return false;
    }
    if (is<Id<Use>>(backing)) {
        const root = code.body.place(copy.place).root;
        if (!is<Id<Slot>>(root)) {
            return false;
        }
        const holder = code.body.slot(root);
        if (
            !outline.within(outline.scope(holder.scope), handoff) ||
            (isTemporary(holder) && !is<Call>(code.body.row(handoff).operation))
        ) {
            return false;
        }
        const needed = points.supporting(backing);
        for (let j: uint32 = 0; j < needed.count(); j += 1) {
            const slot = code.body.slot(needed.at(j));
            // Following a declaration's initializer can also find a forwarding
            // temporary that ended before this read. Its source is protected.
            const block = outline.scope(slot.scope);
            if (is<CaptureSlot>(slot.role) || (outline.within(block, source) && !outline.within(block, handoff))) {
                return false;
            }
        }
    }
    let first = outline.spot(source);
    const last = outline.spot(handoff);
    while (true) {
        const joined = first.block === last.block;
        if (joined && first.position >= last.position) {
            return false;
        }
        // Preservation must hold independently in every reached arm.
        // Only choices encountered after acquisition add alternatives.
        let pending: List<Block> | null = null;
        let arm: Block | null = null;
        let i = first.position + 1;
        let limit = joined ? last.position + 1 : outline.size(first.block);
        while (true) {
            if (i === limit) {
                if (pending === null || rowCount(pending) === 0) {
                    break;
                }
                arm = popRow(pending);
                limit = arm.count;
                i = 0;
                continue;
            }
            const by =
                arm === null ? outline.operation(code.body, new Spot(first.block, i)) : code.body.operation(arm, i);
            i += 1;
            if (!code.reached(by)) {
                continue;
            }
            const op = code.body.row(by).operation;
            if (suspends(op) || is<Loop | Scope | Protect>(op)) {
                return false;
            }
            if (is<Choose>(op)) {
                if (pending === null) {
                    pending = createList<Block>();
                }
                appendRow(pending, op.no);
                appendRow(pending, op.yes);
            }
            if (is<Id<Use>>(backing)) {
                const needed = points.supporting(backing);
                for (let j: uint32 = 0; j < needed.count(); j += 1) {
                    if (!preserved(code, needed.at(j), by, null)) {
                        return false;
                    }
                }
            } else if (!placePreserved(code, copy.place, by)) {
                return false;
            }
        }
        if (joined) {
            return true;
        }
        const owner = outline.owner(first.block);
        if (owner === 0) {
            return false;
        }
        const choice = new Id<OperationRow>(owner - 1);
        if (!is<Choose>(code.body.row(choice).operation)) {
            return false;
        }
        first = outline.spot(choice);
    }
}
