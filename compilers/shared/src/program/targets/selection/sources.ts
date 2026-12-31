import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import {
    type ArmInstalls,
    Coalesce,
    Field,
    Conditional,
    Projection,
    Read,
    ShortCircuit,
} from "../../../core/bodies/expressions.js";
import { wholeSlot } from "../../../core/bodies/fillers.js";
import type { Child } from "../../../core/bodies/links.js";
import { BindingRef, ExpressionRef, type Point } from "../../../core/bodies/structure.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import { Use, slotOf, useTake, useRead, usePut, type Verified } from "../../../core/bodies/verified.js";
import { RunEnd } from "../../../core/bodies/release.js";
import { Call } from "../../../core/operations/call.js";
import { Join } from "../../../core/operations/build.js";
import { Compare } from "../../../core/operations/compute.js";
import { Choose } from "../../../core/operations/control.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Borrow, Copy, Write } from "../../../core/operations/transfer.js";
import { FieldStep, type PlaceId, TargetStep } from "../../../core/storage/place.js";
import { roleImplicitCopy } from "../../../core/storage/origin.js";
import { Slot, type SlotId, isTemporary, constantSlot, SlotUse } from "../../../core/storage/slot.js";
import { is, move, type mut, type uint32 } from "../../../platform/core.js";
import { rowAt } from "../../../platform/list.js";

export function moduleField(code: Verified, points: PointUses, from: OperationId, place: PlaceId): boolean {
    const path = code.body.place(place);
    const holder = path.root;
    const steps = path.steps;
    if (!is<Id<Slot>>(holder) || steps.count < 2 || !is<TargetStep>(code.body.step(code.body.at(steps, 0)))) {
        return false;
    }
    const tree = code.body.structure();
    const node = tree.link(from).point.node;
    if (!is<ExpressionRef>(node)) {
        return false;
    }
    let at = node.position;
    for (let i = steps.count; i > 1; i -= 1) {
        const step = code.body.step(code.body.at(steps, i - 1));
        const projection = rowAt(tree.expressions, at);
        if (!is<FieldStep>(step) || !is<Projection<Child>>(projection.kind)) {
            return false;
        }
        if (
            !is<Field>(projection.kind.part) ||
            projection.kind.part.position !== step.position ||
            projection.kind.base.convert !== null
        ) {
            return false;
        }
        at = projection.kind.base.expression.position;
    }
    const base = rowAt(tree.expressions, at);
    if (!is<Read>(base.kind)) {
        return false;
    }
    const constant = base.kind.root;
    const acquire = base.kind.acquire;
    if (is<BindingRef>(constant) || acquire === null || points.count(acquire) !== 1) {
        return false;
    }
    const id = points.operation(acquire, 0);
    const loan = code.body.row(id).operation;
    if (!code.reached(id) || !is<Borrow>(loan) || !loan.access.read() || !loan.result.same(holder)) {
        return false;
    }
    const origin = code.body.place(loan.place);
    const root = origin.root;
    return origin.steps.count === 0 && !is<Id<Slot>>(root) && root.same(constant);
}

// A constant can carry a loan directly or inside a field. A temporary
// must itself hold the read loan. A second dereference needs its own proof.
export function readHolder(code: Verified, root: SlotId, place: PlaceId): boolean {
    const slot = code.body.slot(root);
    const named = is<SlotUse>(slot.role) && slot.role.same(constantSlot);
    if (!((named && slot.content.owned()) || ((named || isTemporary(slot)) && slot.content.read()))) {
        return false;
    }
    const steps = code.body.place(place).steps;
    let target = false;
    for (let i: uint32 = 0; i < steps.count; i += 1) {
        const step = code.body.step(code.body.at(steps, i));
        if (is<TargetStep>(step)) {
            if (target || (i === 0) !== slot.content.read()) {
                return false;
            }
            target = true;
        }
    }
    return target;
}

export class DeclarationLoans {
    private heads: Uint32Vector;
    private links: Uint32Vector;
    private places: Uint32Vector;

    constructor(count: uint32) {
        this.heads = zeros(count);
        this.links = new Uint32Vector(0xffff_ffff);
        this.places = new Uint32Vector(0xffff_ffff);
    }

    add(this: mut<DeclarationLoans>, slot: SlotId, sources: Uint32Vector): void {
        for (let i: uint32 = 0; i < sources.count(); i += 1) {
            this.links.append(this.heads.at(slot.position));
            this.places.append(sources.at(i));
            this.heads.replace(slot.position, this.places.count());
        }
    }

    first(slot: SlotId): uint32 {
        return this.heads.at(slot.position);
    }
    next(index: uint32): uint32 {
        return this.links.at(index - 1);
    }
    place(index: uint32): uint32 {
        return this.places.at(index - 1);
    }
}

export function installedSlot(code: Verified, points: PointUses, point: Point | null): SlotId | null {
    if (point === null || points.count(point) !== 1) {
        return null;
    }
    const id = points.operation(point, 0);
    const op = code.body.row(id).operation;
    if (!code.reached(id) || !is<Write>(op) || op.view !== null) {
        return null;
    }
    const slot = wholeSlot(code.body, op.place);
    return slot !== null && isTemporary(code.body.slot(slot)) && code.body.slot(slot).content.owned() ? slot : null;
}

export class InstalledChoice {
    readonly decision: OperationId;
    readonly slot: SlotId;
    constructor(decision: OperationId, slot: SlotId) {
        this.decision = decision;
        this.slot = slot;
    }
}

// Completion of the decision includes the selected arm. Do not treat
// either arm write as the unique producer, even for a nested choice.
export function choiceSource(code: Verified, points: PointUses, ref: ExpressionRef): InstalledChoice | null {
    const row = rowAt(code.body.structure().expressions, ref.position);
    if (is<Conditional<Child>>(row.kind)) {
        return joined(code, points, row.kind.test.decision, row.kind.installs);
    }
    if (is<ShortCircuit<Child>>(row.kind)) {
        return joined(code, points, row.kind.left.decision, row.kind.installs);
    }
    if (is<Coalesce<Child>>(row.kind)) {
        return joined(code, points, row.kind.left.decision, row.kind.installs);
    }
    return null;
}

function joined(
    code: Verified,
    points: PointUses,
    decision: Point | null,
    installs: ArmInstalls,
): InstalledChoice | null {
    if (decision === null || points.count(decision) !== 1) {
        return null;
    }
    const id = points.operation(decision, 0);
    if (!code.reached(id) || !code.completes(id) || !is<Choose>(code.body.row(id).operation)) {
        return null;
    }
    const yes = installedSlot(code, points, installs.yes);
    const no = installedSlot(code, points, installs.no);
    return yes !== null && no !== null && yes.same(no) ? new InstalledChoice(id, yes) : null;
}

function copied(code: Verified, points: PointUses, child: ExpressionRef, slot: SlotId): uint32 | null {
    const leaf = rowAt(code.body.structure().expressions, child.position);
    const acquire = is<Read>(leaf.kind)
        ? leaf.kind.acquire
        : is<Projection<Child>>(leaf.kind)
          ? leaf.kind.acquire
          : null;
    if (!is<Read | Projection<Child>>(leaf.kind)) {
        return null;
    }
    const at = acquire ?? points.observed(child);
    for (let i: uint32 = 0; i < points.count(at); i += 1) {
        const id = points.operation(at, i);
        const row = code.body.row(id);
        const op = row.operation;
        if (is<Copy>(op) && code.reached(id) && row.origin.role.same(roleImplicitCopy) && op.result.same(slot)) {
            return id.position;
        }
    }
    return null;
}

// Follow only the written alternatives. Other producers of the same type
// (conversions, fresh values and calls) do not name an available place.
export class ChoiceSources {
    readonly copies: Uint32Vector;
    readonly installs: Uint32Vector;

    constructor(code: Verified, points: PointUses, ref: ExpressionRef, slot: SlotId) {
        const tree = code.body.structure();
        const type = code.body.slot(slot).type;
        const allOperations = code.body.operationCount();
        let copies = new Uint32Vector(allOperations);
        let installs = new Uint32Vector(allOperations);
        let pending = new Uint32Vector(0xffff_ffff);
        pending.append(ref.position);
        pending.append(slot.position);
        let valid = points.valid;
        while (valid && pending.count() !== 0) {
            const target = new Id<Slot>(pending.pop());
            const current = new ExpressionRef(tree.owner, pending.pop());
            const row = rowAt(tree.expressions, current.position);
            if (!row.type.same(type) || !code.body.slot(target).type.same(type)) {
                valid = false;
                break;
            }
            if (!is<Conditional<Child>>(row.kind)) {
                const id = copied(code, points, current, target);
                if (id === null) {
                    valid = false;
                    break;
                }
                copies.append(id);
                continue;
            }
            for (let arm: uint32 = 0; arm < 2; arm += 1) {
                const at = arm === 0 ? row.kind.installs.yes : row.kind.installs.no;
                const child = arm === 0 ? row.kind.yes : row.kind.no;
                const dest = installedSlot(code, points, at);
                if (at === null || dest === null || !dest.same(target) || child.convert !== null) {
                    valid = false;
                    break;
                }
                const id = points.operation(at, 0);
                const op = code.body.row(id).operation;
                if (!is<Write>(op) || !is<Id<Slot>>(op.value) || !isTemporary(code.body.slot(op.value))) {
                    valid = false;
                    break;
                }
                installs.append(id.position);
                pending.append(child.expression.position);
                pending.append(op.value.position);
            }
        }
        if (!valid || installs.count() === 0) {
            copies.clear();
            installs.clear();
        }
        this.copies = move(copies);
        this.installs = move(installs);
    }
}

export class Readers {
    readonly direct: Uint32Vector;
    readonly choices: Uint32Vector;
    readonly counts: Uint32Vector;

    constructor(code: Verified, lent: DeclarationLoans | null) {
        let counts = zeros(code.body.slotCount());
        let sites = zeros(code.body.slotCount());
        for (let i: uint32 = 0; i < code.useCount(); i += 1) {
            const use = code.use(new Id<Use>(i));
            const slot = slotOf(code, use.subject);
            if (slot === null || use.action.same(usePut)) {
                continue;
            }
            const site = use.site;
            if (!is<Id<OperationRow>>(site)) {
                const work = code.action(site).work;
                if (is<RunEnd>(work) && code.release(work.step).plain) {
                    continue;
                }
            }
            const n = counts.at(slot.position) + 1;
            counts.replace(slot.position, n);
            sites.replace(slot.position, 0);
            if (n !== 1 || !is<Id<OperationRow>>(site) || use.until.count !== 0) {
                continue;
            }
            const op = code.body.row(site).operation;
            if (
                (is<Join>(op) && use.action.same(useTake)) ||
                (is<Compare>(op) && use.action.same(useRead)) ||
                (is<Call>(op) && use.access.read() && use.action.same(useTake))
            ) {
                sites.replace(slot.position, site.position + 1);
            }
        }

        let choices = zeros(code.body.slotCount());
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op = code.body.row(id).operation;
            if (is<Borrow>(op) && op.access.read() && isTemporary(code.body.slot(op.result))) {
                const slot = wholeSlot(code.body, op.place);
                if (slot !== null && counts.at(slot.position) === 1) {
                    choices.replace(slot.position, sites.at(op.result.position));
                }
            } else if (lent !== null && is<Write>(op) && is<Id<Slot>>(op.value)) {
                const local = wholeSlot(code.body, op.place);
                if (local !== null && lent.first(local) !== 0 && counts.at(op.value.position) === 1) {
                    choices.replace(op.value.position, id.position + 1);
                }
            }
        }
        this.direct = move(sites);
        this.choices = move(choices);
        this.counts = move(counts);
    }
}
