import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { expressionInputs } from "../../../core/bodies/children.js";
import { Compare as Comparison, Literal, Negate, Projection, Read, Scalar } from "../../../core/bodies/expressions.js";
import { type Fillers, wholeSlot } from "../../../core/bodies/fillers.js";
import type { Child } from "../../../core/bodies/links.js";
import { ExpressionRef, Point, sameNode } from "../../../core/bodies/structure.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import { type Use, type Verified, slotOf, useRead, useTake } from "../../../core/bodies/verified.js";
import type { Support, SupportId } from "../../../core/bodies/release.js";
import { blocksOf } from "../../../core/bodies/walk.js";
import { Call } from "../../../core/operations/call.js";
import { Choose } from "../../../core/operations/control.js";
import { Arithmetic, Compare, Not, Unary } from "../../../core/operations/compute.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Borrow, Copy } from "../../../core/operations/transfer.js";
import { FieldStep, type Place, type PlaceId, SharedStep, TargetStep, selector } from "../../../core/storage/place.js";
import { InputSlot, type Slot, type SlotId, isLocal, isTemporary } from "../../../core/storage/slot.js";
import { type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { type List, appendRow, createList, popRow, rowAt, rowCount } from "../../../platform/list.js";
import { type Outline, Spot } from "../../rows/outline.js";
import type { Homes } from "../control/homes.js";
import { crossed, plainFields } from "../control/storage.js";
import { preserved } from "../selection/transfers.js";

// The verifier can record the same grant at acquisition and at use.
// These rows do not create a second consumer of the loan temporary.
function directRights(code: Verified, maker: OperationId, use: Use, rights: List<Support>): boolean {
    if (use.support.count === 0) {
        return rowCount(rights) === 0;
    }
    const site = use.site;
    const loan = code.body.row(maker).operation;
    if (
        use.support.count !== 1 ||
        !use.action.same(useTake) ||
        !use.access.read() ||
        !is<Id<OperationRow>>(site) ||
        !is<Call>(code.body.row(site).operation) ||
        !is<Borrow>(loan) ||
        !loan.access.read() ||
        code.fails(maker)
    ) {
        return false;
    }
    const place = code.body.place(loan.place);
    const root = place.root;
    if (!is<Id<Slot>>(root) || isTemporary(code.body.slot(root))) {
        return false;
    }
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const step = code.body.step(code.body.at(place.steps, i));
        if (!is<FieldStep | SharedStep>(step) && !(i === 0 && is<TargetStep>(step))) {
            return false;
        }
    }
    const support = code.support(code.at(use.support, 0));
    for (let i: uint32 = 0; i <= rowCount(rights); i += 1) {
        const right = i === 0 ? support : rowAt(rights, i - 1);
        if (
            right.grant === null ||
            !right.grant.same(maker) ||
            !right.access.read() ||
            !right.at.same(support.at) ||
            !right.backing.same(loan.place) ||
            right.parent !== null ||
            right.needsParent ||
            right.through.count !== 0
        ) {
            return false;
        }
    }
    return true;
}

// A module constant, a binding that nothing changes, empties or replaces while the use can still read it, or what an
// input lends for reading. The loan of an input lasts for the whole call. Or a plain field of one of them.
export function fixed(code: Verified, points: PointUses, homes: Homes, ref: ExpressionRef, site: OperationId): boolean {
    const place = points.place(ref);
    if (place === null) {
        return false;
    }
    const view = code.body.place(place);
    const root = view.root;
    // A module constant lies in static memory. Nothing changes, empties or ends it.
    if (!is<Id<Slot>>(root)) {
        return plainFields(code, place, 0);
    }
    const slot = code.body.slot(root);
    const state = homes.state(root);
    const lent =
        is<InputSlot>(slot.role) &&
        slot.content.read() &&
        view.steps.count !== 0 &&
        is<TargetStep>(code.body.step(code.body.at(view.steps, 0)));
    return (
        (lent || slot.content.owned()) &&
        plainFields(code, place, lent ? 1 : 0) &&
        (is<InputSlot>(slot.role) || isLocal(slot)) &&
        state.stable &&
        !state.consumed &&
        !state.partial &&
        !state.conditional &&
        homes.outline.within(homes.outline.scope(slot.scope), site)
    );
}

// A place that stays the same while the loan of it lasts. The value in it may change through this loan only.
function located(code: Verified, points: PointUses, homes: Homes, ref: ExpressionRef, site: OperationId): boolean {
    const id = points.place(ref);
    const place = id === null ? null : code.body.place(id);
    const root = place === null ? null : place.root;
    if (id === null || place === null || !is<Id<Slot>>(root)) {
        return false;
    }
    const slot = code.body.slot(root);
    const state = homes.state(root);
    const through = place.steps.count !== 0 && is<TargetStep>(code.body.step(code.body.at(place.steps, 0)));
    return (
        (through ? !slot.content.owned() && state.sole : slot.content.owned()) &&
        plainFields(code, id, through ? 1 : 0) &&
        (is<InputSlot>(slot.role) || isLocal(slot)) &&
        !state.partial &&
        !state.conditional &&
        homes.outline.within(homes.outline.scope(slot.scope), site)
    );
}

// Whether the expression only lends its place.
function lends(code: Verified, points: PointUses, ref: ExpressionRef, phases: uint32): boolean {
    let found = false;
    for (let i: uint32 = 0; i < phases; i += 1) {
        const at = new Point(ref, i);
        for (let j: uint32 = 0; j < points.count(at); j += 1) {
            const id = points.operation(at, j);
            if (code.reached(id)) {
                if (!is<Borrow>(code.body.row(id).operation)) {
                    return false;
                }
                found = true;
            }
        }
    }
    return found;
}

// Whether the expression has the same value and no effect at every point up to the use. Then the use may evaluate it.
function steady(code: Verified, points: PointUses, homes: Homes, ref: ExpressionRef, site: OperationId): boolean {
    const tree = code.body.structure();
    let pending = createList<ExpressionRef>();
    appendRow(pending, ref);
    while (rowCount(pending) !== 0) {
        const current = popRow(pending);
        const row = rowAt(tree.expressions, current.position);
        if (is<Literal>(row.kind)) {
            continue;
        }
        const read = is<Read | Projection<Child>>(row.kind);
        if (read && lends(code, points, current, rowCount(row.site.phases))) {
            if (!located(code, points, homes, current, site)) {
                return false;
            }
            continue;
        }
        if (
            read
                ? !fixed(code, points, homes, current, site)
                : !is<Scalar<Child> | Comparison<Child> | Negate<Child>>(row.kind)
        ) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(row.site.phases); i += 1) {
            const at = new Point(current, i);
            for (let j: uint32 = 0; j < points.count(at); j += 1) {
                const id = points.operation(at, j);
                const op = code.body.row(id).operation;
                if (
                    code.reached(id) &&
                    (code.fails(id) || !(read ? is<Copy>(op) : is<Arithmetic | Unary | Not | Compare>(op)))
                ) {
                    return false;
                }
            }
        }
        if (read) {
            continue;
        }
        const inputs = expressionInputs(row);
        for (let i: uint32 = 0; i < rowCount(inputs); i += 1) {
            const input = rowAt(inputs, i);
            if (input.convert !== null || input.decision !== null) {
                return false;
            }
            appendRow(pending, input.expression);
        }
    }
    return true;
}

// Whether something between the observation and the use can change what the use would read.
export function held(code: Verified, points: PointUses, homes: Homes, maker: OperationId, use: Use): boolean {
    const site = use.site;
    const slot = slotOf(code, use.subject);
    if (slot === null || !is<Id<OperationRow>>(site)) {
        return false;
    }
    const state = homes.state(slot);
    if (state.suspended) {
        return true;
    }
    const direct =
        isTemporary(code.body.slot(slot)) &&
        state.singleDemand() &&
        homes.consumers().at(slot.position) === 1 &&
        !homes.required(slot.position) &&
        use.until.count === 0 &&
        directRights(code, maker, use, state.rights);
    return (
        crossed(code, homes.outline, maker, site, direct ? points : null) && !settled(code, points, homes, maker, site)
    );
}

// Whether the maker gives the same value, without an effect, if it runs only at the site.
export function settled(
    code: Verified,
    points: PointUses,
    homes: Homes,
    maker: OperationId,
    site: OperationId,
): boolean {
    const source = code.body.structure().link(maker).point.node;
    return is<ExpressionRef>(source) && steady(code, points, homes, source, site);
}

// A read before the handoff, by its producing child. With no take at the handoff the read itself ends the interval.
export function heldReads(code: Verified, points: PointUses, makers: Fillers, homes: Homes): Uint32Vector {
    const tree = code.body.structure();
    let saves = zeros(rowCount(tree.expressions));
    if (!points.valid) {
        return move(saves);
    }
    for (let i: uint32 = 0; i < code.useCount(); i += 1) {
        const use = code.use(new Id<Use>(i));
        const site = use.site;
        if (!use.action.same(useRead) || !is<Id<OperationRow>>(site)) {
            continue;
        }
        const subject = use.subject;
        const slot = is<Id<Place>>(subject) ? wholeSlot(code.body, subject) : slotOf(code, subject);
        const maker = slot === null || !isTemporary(code.body.slot(slot)) ? null : makers.source(slot);
        if (slot === null || maker === null) {
            continue;
        }
        const at = tree.link(maker).point;
        const node = at.node;
        if (
            is<ExpressionRef>(node) &&
            at.phase <= points.observed(node).phase &&
            sameNode(points.parent(node), tree.link(site).point.node) &&
            held(code, points, homes, maker, use)
        ) {
            saves.replace(node.position, slot.position + 1);
        }
    }
    return move(saves);
}

function namesIndex(code: Verified, index: SlotId, place: PlaceId): boolean {
    const view = code.body.place(place);
    const root = view.root;
    if (is<Id<Slot>>(root) && root.same(index)) {
        return true;
    }
    for (let i: uint32 = 0; i < view.steps.count; i += 1) {
        const at = selector(code.body.step(code.body.at(view.steps, i)));
        if (at !== null && at.same(index)) {
            return true;
        }
    }
    return false;
}

// Whether the loan reaches its backing through this index. A support keeps the steps that lead from its parent.
function reachesThrough(code: Verified, index: SlotId, first: SupportId): boolean {
    let next: SupportId | null = first;
    while (next !== null) {
        const right = code.support(next);
        if (namesIndex(code, index, right.at) || namesIndex(code, index, right.backing)) {
            return true;
        }
        for (let i: uint32 = 0; i < right.through.count; i += 1) {
            const at = selector(code.body.step(code.at(right.through, i)));
            if (at !== null && at.same(index)) {
                return true;
            }
        }
        next = right.parent;
    }
    return false;
}

// Whether this operation selects with the index, itself or through a loan.
function selectsWith(code: Verified, index: SlotId, by: OperationId): boolean {
    const uses = code.uses(by);
    for (let i: uint32 = 0; i < uses.count; i += 1) {
        const use = code.use(code.at(uses, i));
        const subject = use.subject;
        if (is<Id<Slot>>(subject) ? subject.same(index) : is<Id<Place>>(subject) && namesIndex(code, index, subject)) {
            return true;
        }
        for (let j: uint32 = 0; j < use.support.count; j += 1) {
            if (reachesThrough(code, index, code.at(use.support, j))) {
                return true;
            }
        }
    }
    return false;
}

// What the operations of one stretch of the body do with a copied index.
class IndexEvents {
    changes: boolean;
    selects: boolean;

    constructor() {
        this.changes = false;
        this.selects = false;
    }

    // The operation and everything in its blocks.
    add(this: mut<IndexEvents>, code: Verified, copy: CopiedIndex, first: OperationId): void {
        let pending = new Uint32Vector(0xffff_ffff);
        pending.append(first.position);
        while (pending.count() !== 0) {
            const id = new Id<OperationRow>(pending.pop());
            if (!code.reached(id)) {
                continue;
            }
            this.changes = this.changes || !preserved(code, copy.original, id, null);
            this.selects = this.selects || selectsWith(code, copy.index, id);
            const parts = blocksOf(code.body.row(id).operation);
            for (let i: uint32 = 0; i < rowCount(parts); i += 1) {
                const part = rowAt(parts, i);
                for (let j: uint32 = 0; j < part.count; j += 1) {
                    pending.append(code.body.operation(part, j).position);
                }
            }
        }
    }
}

// An index slot and the variable that it copies.
export class CopiedIndex implements ImplicitlyCopyable {
    readonly index: SlotId;
    readonly original: SlotId;

    constructor(index: SlotId, original: SlotId) {
        this.index = index;
        this.original = original;
    }
}

// Nothing changes the variable between its copy into the index and the last access that selects with the index.
// A round makes its own copy, so a change after that access concerns only the next copy.
export function keepsIndex(code: Verified, outline: Outline, maker: OperationId, copy: CopiedIndex): boolean {
    let spot = outline.spot(maker);
    let changed = false;
    while (true) {
        for (let at = spot.position + 1; at < outline.size(spot.block); at += 1) {
            let events = new IndexEvents();
            events.add(code, copy, outline.operation(code.body, new Spot(spot.block, at)));
            changed = changed || events.changes;
            if (events.selects && changed) {
                return false;
            }
        }
        const owner = outline.owner(spot.block);
        if (owner === 0) {
            return true;
        }
        const outer = new Id<OperationRow>(owner - 1);
        const operation = code.body.row(outer).operation;
        // The other arm of a choice does not run. What else stands in a loop or beside a handler can run next.
        if (!is<Choose>(operation)) {
            const here = outline.operation(code.body, new Spot(spot.block, 0));
            const parts = blocksOf(operation);
            let events = new IndexEvents();
            for (let i: uint32 = 0; i < rowCount(parts); i += 1) {
                const part = rowAt(parts, i);
                const own = part.count !== 0 && code.body.operation(part, 0).same(here);
                for (let j: uint32 = 0; j < (own ? spot.position : part.count); j += 1) {
                    events.add(code, copy, code.body.operation(part, j));
                }
            }
            if (events.selects) {
                return false;
            }
            changed = changed || events.changes;
        }
        spot = outline.spot(outer);
    }
}
