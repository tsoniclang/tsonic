import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { behind, filled, wholeSlot } from "../../core/bodies/fillers.js";
import { Inputs } from "../../core/bodies/inputs.js";
import { type Action, Occupied, Select, Possible, Replace, Shorten } from "../../core/bodies/release.js";
import {
    Arm,
    Direct,
    type Facts,
    Prefix,
    type PrefixSource,
    type Subject,
    type Use,
    useRead,
    useLend,
    usePut,
} from "../../core/bodies/verified.js";
import { BlockWalk, blocksOf, last } from "../../core/bodies/walk.js";
import { ArrayBuild, Join, Widen } from "../../core/operations/build.js";
import { Call, type Target } from "../../core/operations/call.js";
import { Advance, Choose, Loop, Protect, Scope } from "../../core/operations/control.js";
import type { Operation, OperationId, OperationRow } from "../../core/operations/operation.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import type { Block } from "../../core/storage/block.js";
import { roleImplicitCopy } from "../../core/storage/origin.js";
import { Edge, wayClosed, wayFailed, wayLeft } from "../../core/bodies/edge.js";
import { appendRow, popRow, rowAt, rowCount } from "../../platform/list.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    type Place,
    type PlaceId,
    selector,
    SharedStep,
    type Step,
    TargetStep,
    type Taken,
} from "../../core/storage/place.js";
import { Run, type BodyPool, type VerifiedPool } from "../../core/storage/run.js";
import { isTemporary, type Slot, type SlotId } from "../../core/storage/slot.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import {
    listAppend,
    listAppendOwned,
    ListAction,
    MachineTarget,
    slicePart,
    listPush,
    SliceAction,
} from "../../core/operations/machine.js";

function input(body: Body, items: Run<Taken, BodyPool>, at: uint32): SlotId | null {
    if (at >= items.count) {
        return null;
    }
    const value = body.rows.taken.at(body.rows.pool.at(items, at));
    return is<Id<Slot>>(value) ? value : null;
}

function delivers(facts: Facts, id: OperationId): boolean {
    const outcome = facts.operations.at(id).outcome;
    return outcome.reached && outcome.completes;
}

function store(body: Body, facts: Facts, block: Block): OperationId | null {
    let id = last(body, block);
    while (id !== null) {
        const op = body.row(id).operation;
        if (!is<Scope>(op)) {
            return is<Write>(op) && delivers(facts, id) ? id : null;
        }
        if (!delivers(facts, id)) {
            return null;
        }
        id = last(body, op.body);
    }
    return null;
}

function armSlot(body: Body, id: OperationId | null): SlotId | null {
    return id === null ? null : filled(body, body.row(id).operation);
}

function forwards(body: Body, op: Operation): SlotId | null {
    if (is<Join>(op)) {
        return input(body, op.parts, 0);
    }
    if (is<Widen>(op)) {
        return is<Id<Slot>>(op.value) ? op.value : null;
    }
    if (is<Write>(op)) {
        return is<Id<Slot>>(op.value) ? op.value : null;
    }
    return is<Move>(op) ? wholeSlot(body, op.place) : null;
}

function occupied(facts: Facts, write: OperationId): boolean {
    const starts = facts.operations.at(write).starts;
    let found = false;
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = facts.pool.at(starts, i);
        if (!is<Replace>(facts.starts.at(start).site) || !is<Possible>(facts.answers.at(start))) {
            continue;
        }
        const prior = facts.replaced.at(start);
        if (prior === null || !is<Occupied>(facts.replacements.at(prior))) {
            return false;
        }
        found = true;
    }
    return found;
}

export function equalStep(a: Step, b: Step): boolean {
    if (is<FieldStep>(a)) {
        return is<FieldStep>(b) && a.position === b.position;
    }
    if (is<SharedStep>(a)) {
        return is<SharedStep>(b) && a.name === b.name;
    }
    if (is<ArmStep>(a)) {
        return is<ArmStep>(b) && a.type.same(b.type);
    }
    if (is<TargetStep>(a)) {
        return is<TargetStep>(b);
    }
    if (!is<ElementStep>(b)) {
        return false;
    }
    const left = a.index;
    const right = b.index;
    if (is<Id<Slot>>(left)) {
        return is<Id<Slot>>(right) && left.same(right);
    }
    return !is<Id<Slot>>(right) && left.same(right);
}

// Widen can put the same active payload back under its existing tag.
function sameStorage(body: Body, source: PlaceId, target: PlaceId): boolean {
    if (source.same(target)) {
        return true;
    }
    const from = body.place(source);
    const to = body.place(target);
    const root = from.root;
    const other = to.root;
    if (!is<Id<Slot>>(root) || !is<Id<Slot>>(other) || !root.same(other)) {
        return false;
    }
    if (from.steps.count < to.steps.count) {
        return false;
    }
    for (let i: uint32 = 0; i < from.steps.count; i += 1) {
        const step = body.step(body.at(from.steps, i));
        if (i < to.steps.count) {
            if (!equalStep(step, body.step(body.at(to.steps, i)))) {
                return false;
            }
        } else if (!is<ArmStep>(step)) {
            return false;
        }
    }
    return true;
}

function rootSlot(body: Body, place: PlaceId): SlotId | null {
    const root = body.place(place).root;
    return is<Id<Slot>>(root) ? root : null;
}

// Two places of one root share storage unless their paths part at two fields.
function shares(body: Body, left: PlaceId, right: PlaceId): boolean {
    const from = body.place(left);
    const to = body.place(right);
    const root = from.root;
    const other = to.root;
    if (!is<Id<Slot>>(root) || !is<Id<Slot>>(other)) {
        return true;
    }
    if (!root.same(other)) {
        return false;
    }
    for (let i: uint32 = 0; i < from.steps.count && i < to.steps.count; i += 1) {
        const a = body.step(body.at(from.steps, i));
        const b = body.step(body.at(to.steps, i));
        if (!equalStep(a, b)) {
            return !is<FieldStep>(a) || !is<FieldStep>(b);
        }
    }
    return true;
}

// A saved index or entry is part of the address. An unrelated field
// of the same root is not. A possible alias is enough to prevent reuse.
function touches(body: Body, source: PlaceId, changed: Subject): boolean {
    const from = body.place(source);
    const root = from.root;
    if (!is<Id<Slot>>(root)) {
        return true;
    }
    const place = is<Id<Place>>(changed) ? body.place(changed) : null;
    const slot =
        place === null ? (is<Id<Slot>>(changed) ? changed : null) : is<Id<Slot>>(place.root) ? place.root : null;
    if (slot === null) {
        return false;
    }
    if (root.same(slot)) {
        return !is<Id<Place>>(changed) || shares(body, source, changed);
    }
    for (let i: uint32 = 0; i < from.steps.count; i += 1) {
        const index = selector(body.step(body.at(from.steps, i)));
        if (index !== null && index.same(slot)) {
            return true;
        }
    }
    return false;
}

function changes(body: Body, facts: Facts, source: PlaceId, uses: Run<Use, VerifiedPool>): boolean {
    for (let i: uint32 = 0; i < uses.count; i += 1) {
        const use = facts.uses.at(facts.pool.at(uses, i));
        if (use.action.same(useRead) || use.action.same(useLend)) {
            continue;
        }
        if (touches(body, source, use.subject)) {
            return true;
        }
        // Consuming a read loan does not change its referent. A mutable
        // receiver or a captured mutable grant can change its backing.
        if (use.access.read() || use.action.same(usePut)) {
            continue;
        }
        for (let j: uint32 = 0; j < use.support.count; j += 1) {
            const support = facts.supports.at(facts.pool.at(use.support, j));
            if (support.access.mutable() && touches(body, source, support.backing)) {
                return true;
            }
        }
    }
    return false;
}

// Only actions on normal delivery can lie between an expression and
// the Write receiving it. A failure or close abandons the construction.
function cleanupChanges(body: Body, facts: Facts, source: PlaceId, id: OperationId): boolean {
    const starts = facts.operations.at(id).starts;
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = facts.pool.at(starts, i);
        const site = facts.starts.at(start).site;
        if (is<Edge>(site) && (site.way.same(wayFailed) || site.way.same(wayClosed) || site.way.same(wayLeft))) {
            continue;
        }
        if (!is<Edge | Replace | Shorten>(site)) {
            continue;
        }
        const answer = facts.answers.at(start);
        if (!is<Possible>(answer)) {
            continue;
        }
        const first = facts.routes.at(answer.route).first;
        if (first === null) {
            continue;
        }
        let todo = new IdList<Action>();
        todo.append(first);
        while (todo.count() !== 0) {
            const action = todo.pop();
            if (changes(body, facts, source, facts.actionUses.at(action))) {
                return true;
            }
            const row = facts.actions.at(action);
            const choice = row.work;
            if (is<Select>(choice)) {
                if (choice.yes !== null) {
                    todo.append(choice.yes);
                }
                if (choice.no !== null) {
                    todo.append(choice.no);
                }
            }
            if (row.then !== null) {
                todo.append(row.then);
            }
        }
    }
    return false;
}

// Parent blocks precede their children. A supplying read in one arm
// continues after the choice. A choice reached later is checked in both
// arms. Operation ids themselves do not give execution order.
class Passage {
    private after: Uint32Vector;

    constructor(body: Body) {
        this.after = zeros(body.rows.operations.count());
        let walk = new BlockWalk(body);
        while (walk.more()) {
            const entry = walk.next(body);
            let next: uint32 = entry.owner === 0 ? 0 : this.after.at(entry.owner - 1);
            for (let j = entry.block.count; j !== 0; j -= 1) {
                const op = body.operation(entry.block, j - 1);
                this.after.replace(op.position, next);
                next = op.position + 1;
            }
        }
    }

    next(id: OperationId): OperationId | null {
        const step = this.after.at(id.position);
        return step === 0 ? null : new Id<OperationRow>(step - 1);
    }

    stable(body: Body, facts: Facts, place: PlaceId, id: OperationId): boolean {
        const row = facts.operations.at(id);
        if (!row.outcome.reached) {
            return true;
        }
        return !changes(body, facts, place, row.uses) && !cleanupChanges(body, facts, place, id);
    }

    nested(body: Body, facts: Facts, place: PlaceId, op: Operation): boolean {
        let pending = blocksOf(op);
        while (rowCount(pending) !== 0) {
            const block = popRow(pending);
            const end = last(body, block);
            if (end === null || !facts.operations.at(end).outcome.completes) {
                continue;
            }
            for (let i: uint32 = 0; i < block.count; i += 1) {
                const next = body.operation(block, i);
                if (!this.stable(body, facts, place, next)) {
                    return false;
                }
                const children = blocksOf(body.row(next).operation);
                for (let j: uint32 = 0; j < rowCount(children); j += 1) {
                    appendRow(pending, rowAt(children, j));
                }
            }
        }
        return true;
    }
}

// Construction dependencies point backwards. A choice has one supplying store
// per delivering arm. An append points at the preceding state of its own list.
function readPart(target: Target): boolean {
    return is<MachineTarget>(target) && is<SliceAction>(target.operation) && slicePart.same(target.operation.action);
}

function borrowedSpread(target: Target): boolean {
    return is<MachineTarget>(target) && is<ListAction>(target.operation) && listAppend.same(target.operation.action);
}

class Links {
    private passage: Passage;
    private fills: Uint32Vector;
    private makers: Uint32Vector;
    private uses: Uint32Vector;
    private previous: Uint32Vector;
    private seen: Uint32Vector;
    private todo: IdList<OperationRow>;

    constructor(body: Body, facts: Facts) {
        const count = body.rows.slots.count();
        this.passage = new Passage(body);
        this.fills = zeros(count);
        this.makers = zeros(count);
        this.uses = zeros(count);
        this.previous = zeros(body.rows.operations.count());
        this.seen = zeros(body.rows.operations.count());
        this.todo = new IdList<OperationRow>();
        let inputs = new Inputs();
        for (let i: uint32 = 0; i < body.rows.operations.count(); i += 1) {
            const id = new Id<OperationRow>(i);
            const op = body.row(id).operation;
            inputs.read(body.rows, op);
            for (let j: uint32 = 0; j < inputs.count(); j += 1) {
                const slot = inputs.at(j).slot;
                const count = this.uses.at(slot.position);
                this.uses.replace(slot.position, count + 1);
            }
            const slot = filled(body, op);
            if (slot !== null) {
                const prior = this.makers.at(slot.position);
                this.makers.replace(slot.position, prior === 0 ? i + 1 : 0xffff_ffff);
            }
            if (is<Call>(op)) {
                this.append(body, id, op);
            }
        }
        for (let i: uint32 = 0; i < body.rows.operations.count(); i += 1) {
            const id = new Id<OperationRow>(i);
            const op = body.row(id).operation;
            if (is<Choose>(op)) {
                this.choice(body, facts, id, op);
            }
        }
    }

    private source(slot: SlotId | null): OperationId | null {
        if (slot === null) {
            return null;
        }
        const maker = this.makers.at(slot.position);
        return maker === 0 || maker === 0xffff_ffff ? null : new Id<OperationRow>(maker - 1);
    }

    private choice(this: mut<Links>, body: Body, facts: Facts, id: OperationId, op: Choose): void {
        const yes = armSlot(body, store(body, facts, op.yes));
        const no = armSlot(body, store(body, facts, op.no));
        if (yes !== null && no !== null && !yes.same(no)) {
            return;
        }
        const slot = yes ?? no;
        if (slot === null || !isTemporary(body.slot(slot))) {
            return;
        }
        if (yes === null || no === null) {
            const other = last(body, yes === null ? op.yes : op.no);
            if (other === null || delivers(facts, other)) {
                return;
            }
        }
        this.makers.replace(slot.position, id.position + 1);
    }

    private append(this: mut<Links>, body: Body, id: OperationId, call: Call): void {
        const target = call.target;
        if (!is<MachineTarget>(target) || !is<ListAction>(target.operation)) {
            return;
        }
        if (!(
            listAppend.same(target.operation.action) ||
            listAppendOwned.same(target.operation.action) ||
            listPush.same(target.operation.action)
        )) {
            return;
        }
        const loan = this.source(input(body, call.inputs, 0));
        if (loan === null) {
            return;
        }
        const access = body.row(loan).operation;
        if (!is<Borrow>(access)) {
            return;
        }
        const list = wholeSlot(body, access.place);
        if (list === null || !isTemporary(body.slot(list))) {
            return;
        }
        const prior = this.source(list);
        if (prior === null) {
            return;
        }
        this.previous.replace(id.position, prior.position + 1);
        const fills = this.fills.at(list.position);
        this.fills.replace(list.position, fills + 1);
        this.makers.replace(list.position, id.position + 1);
    }

    private direct(this: mut<Links>, facts: mut<Facts>, ids: mut<IdList<PrefixSource>>, id: OperationId | null): void {
        if (id === null) {
            return;
        }
        this.todo.append(id);
        ids.append(facts.sources.add(new Direct(id)));
    }

    private arm(
        this: mut<Links>,
        facts: mut<Facts>,
        ids: mut<IdList<PrefixSource>>,
        choice: OperationId,
        yes: boolean,
        id: OperationId | null,
    ): void {
        if (id === null) {
            return;
        }
        this.todo.append(id);
        ids.append(facts.sources.add(new Arm(choice, yes, id)));
    }

    private expand(this: mut<Links>, body: Body, facts: mut<Facts>, id: OperationId): Run<PrefixSource, VerifiedPool> {
        const op = body.row(id).operation;
        let ids = new IdList<PrefixSource>();
        if (is<Choose>(op)) {
            const yes = store(body, facts, op.yes);
            const no = store(body, facts, op.no);
            this.arm(facts, ids, id, true, yes);
            this.arm(facts, ids, id, false, no);
        } else if (is<Call>(op)) {
            const prior = this.previous.at(id.position);
            if (prior !== 0) {
                this.direct(facts, ids, new Id<OperationRow>(prior - 1));
            }
            const target = op.target;
            if (this.spread(body, id, op) !== null || readPart(target)) {
                const arg: uint32 = readPart(target) ? 0 : 2;
                const source = this.source(input(body, op.inputs, arg));
                this.direct(facts, ids, source);
            }
        } else {
            const slot = forwards(body, op);
            const source = this.source(slot);
            if (slot !== null && isTemporary(body.slot(slot))) {
                this.direct(facts, ids, source);
            }
        }
        return facts.pool.run(ids);
    }

    // The first spread must cover the entire original list. A bounded
    // slice, an owned append, or a spread after leading items cannot give.
    private spread(body: Body, id: OperationId, call: Call): PlaceId | null {
        const target = call.target;
        if (!borrowedSpread(target)) {
            return null;
        }
        const before = this.previous.at(id.position);
        if (before === 0) {
            return null;
        }
        const build = body.row(new Id<OperationRow>(before - 1)).operation;
        if (!is<ArrayBuild>(build) || build.elements.count !== 0) {
            return null;
        }
        const view = this.source(input(body, call.inputs, 2));
        if (view === null) {
            return null;
        }
        const part = body.row(view).operation;
        if (is<Borrow>(part)) {
            return is<MachineTarget>(target) && part.access.read() && body.slot(part.result).type.same(target.type)
                ? part.place
                : null;
        }
        if (!is<Call>(part) || part.inputs.count !== 1) {
            return null;
        }
        const method = part.target;
        if (!readPart(method)) {
            return null;
        }
        const loan = this.source(input(body, part.inputs, 0));
        if (loan === null) {
            return null;
        }
        const source = body.row(loan).operation;
        return is<Borrow>(source) && source.access.read() ? source.place : null;
    }

    // Compound assignment holds the destination through a temporary loan.
    private original(body: Body, place: PlaceId): PlaceId {
        const slot = behind(body, place);
        if (slot === null || !isTemporary(body.slot(slot))) {
            return place;
        }
        const id = this.source(slot);
        if (id === null) {
            return place;
        }
        const op = body.row(id).operation;
        return is<Borrow>(op) ? op.place : place;
    }

    private supplier(body: Body, pending: mut<IdList<OperationRow>>, slot: SlotId | null): void {
        if (slot === null || !isTemporary(body.slot(slot))) {
            return;
        }
        const id = this.source(slot);
        if (id !== null) {
            pending.append(id);
        }
    }

    // Whether this operation reads through a loan whose backing shares storage with the place. A loan at the root of the
    // path that is read belongs to this path. The comparison of the two paths decides about it.
    private lends(body: Body, facts: Facts, place: PlaceId, id: OperationId, read: PlaceId | null): boolean {
        const path = read === null ? null : rootSlot(body, read);
        const uses = facts.operations.at(id).uses;
        for (let i: uint32 = 0; i < uses.count; i += 1) {
            const use = facts.uses.at(facts.pool.at(uses, i));
            for (let j: uint32 = 0; j < use.support.count; j += 1) {
                const support = facts.supports.at(facts.pool.at(use.support, j));
                const root = rootSlot(body, support.backing);
                if (path !== null && root !== null && path.same(root)) {
                    continue;
                }
                if (shares(body, this.original(body, support.backing), place)) {
                    return true;
                }
            }
        }
        return false;
    }

    // Follow only the value supplied as another part. It may not lend from the
    // place, neither directly nor through a loan that a binding holds. An independent
    // call can observe the old place and finish before this construction takes it.
    private repeated(body: Body, facts: Facts, place: PlaceId, op: Operation): boolean {
        if (!is<Join>(op) && !(is<Call>(op) && borrowedSpread(op.target))) {
            return false;
        }
        let pending = new IdList<OperationRow>();
        if (is<Join>(op)) {
            for (let i: uint32 = 1; i < op.parts.count; i += 1) {
                this.supplier(body, pending, input(body, op.parts, i));
            }
        } else if (is<Call>(op)) {
            this.supplier(body, pending, input(body, op.inputs, 2));
        }
        const source = this.original(body, place);
        while (pending.count() !== 0) {
            const id = pending.pop();
            const part = body.row(id).operation;
            const from = is<Copy>(part)
                ? part.place
                : is<Borrow>(part)
                  ? part.place
                  : is<Move>(part)
                    ? part.place
                    : null;
            if (this.lends(body, facts, source, id, from)) {
                return true;
            }
            if (from !== null) {
                if (shares(body, this.original(body, from), source)) {
                    return true;
                }
                this.supplier(body, pending, wholeSlot(body, from));
            } else if (is<Choose>(part)) {
                const yes = store(body, facts, part.yes);
                const no = store(body, facts, part.no);
                if (yes !== null) {
                    pending.append(yes);
                }
                if (no !== null) {
                    pending.append(no);
                }
            } else if (is<Call>(part)) {
                const target = part.target;
                if (readPart(target)) {
                    this.supplier(body, pending, input(body, part.inputs, 0));
                }
            } else if (is<Write | Widen>(part)) {
                this.supplier(body, pending, forwards(body, part));
            }
        }
        return false;
    }

    unchanged(body: Body, facts: Facts, place: PlaceId, read: OperationId, write: OperationId): boolean {
        if (!facts.operations.at(read).outcome.completes || cleanupChanges(body, facts, place, read)) {
            return false;
        }
        let id = this.passage.next(read);
        while (id !== null) {
            if (id.same(write)) {
                return true;
            }
            if (!this.passage.stable(body, facts, place, id)) {
                return false;
            }
            const op = body.row(id).operation;
            if (is<Choose | Scope | Protect | Loop | Advance>(op) && !this.passage.nested(body, facts, place, op)) {
                return false;
            }
            // Only the linked construction on this arm can take this prefix.
            if (this.seen.at(id.position) === write.position + 1 && this.repeated(body, facts, place, op)) {
                return false;
            }
            id = this.passage.next(id);
        }
        return false;
    }

    private gives(body: Body, facts: Facts, id: OperationId, write: OperationId): boolean {
        const op = body.row(id).operation;
        const place =
            is<Copy>(op) && body.row(id).origin.role.same(roleImplicitCopy)
                ? op.place
                : is<Call>(op)
                  ? this.spread(body, id, op)
                  : null;
        if (place === null) {
            return false;
        }
        const dest = body.row(write).operation;
        if (!is<Write>(dest) || !sameStorage(body, place, dest.place) || !occupied(facts, write)) {
            return false;
        }
        return this.unchanged(body, facts, place, id, write);
    }

    link(this: mut<Links>, body: Body, facts: mut<Facts>, write: OperationId, value: Taken): Run<Prefix, VerifiedPool> {
        if (!is<Id<Slot>>(value) || !isTemporary(body.slot(value))) {
            return new Run<Prefix, VerifiedPool>(0, 0);
        }
        const source = this.source(value);
        if (source === null) {
            return new Run<Prefix, VerifiedPool>(0, 0);
        }
        this.todo.clear();
        this.todo.append(source);
        let found = false;
        let ids = new IdList<Prefix>();
        const start = facts.sources.count();
        for (let i: uint32 = 0; i < this.todo.count(); i += 1) {
            const id = this.todo.at(i);
            if (this.seen.at(id.position) === write.position + 1) {
                continue;
            }
            this.seen.replace(id.position, write.position + 1);
            const op = body.row(id).operation;
            if (is<Join>(op)) {
                found = true;
            }
            if (is<Call>(op) && this.spread(body, id, op) !== null) {
                found = true;
            }
            const result = filled(body, op);
            if (result !== null && this.uses.at(result.position) !== this.fills.at(result.position) + 1) {
                found = false;
                break;
            }
            const sources = this.expand(body, facts, id);
            const give = this.gives(body, facts, id, write);
            ids.append(facts.prefixes.add(new Prefix(id, sources, give)));
        }
        if (found) {
            return facts.pool.run(ids);
        }
        while (facts.sources.count() > start) {
            facts.sources.pop();
        }
        while (ids.count() !== 0) {
            ids.pop();
            facts.prefixes.pop();
        }
        return new Run<Prefix, VerifiedPool>(0, 0);
    }
}

export function fillPrefixes(body: Body, facts: mut<Facts>): void {
    let links = new Links(body, facts);
    for (let i: uint32 = 0; i < body.rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        const op = body.row(id).operation;
        const run = is<Write>(op) ? links.link(body, facts, id, op.value) : new Run<Prefix, VerifiedPool>(0, 0);
        facts.prefix.append(run);
    }
}
