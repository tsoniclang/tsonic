import { Block } from "../../core/storage/block.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Fillers, wholeSlot } from "../../core/bodies/fillers.js";
import { BlockWalk, suspends } from "../../core/bodies/walk.js";
import type { SupportId } from "../../core/bodies/release.js";
import { type Use, type Verified, useChange, usePut, useRead, useTake } from "../../core/bodies/verified.js";
import { Widen } from "../../core/operations/build.js";
import { Call } from "../../core/operations/call.js";
import { Compare, Test } from "../../core/operations/compute.js";
import { Choose, Loop, Scope, Protect } from "../../core/operations/control.js";
import { Borrow, Copy, Write } from "../../core/operations/transfer.js";
import { roleImplicitCopy } from "../../core/storage/origin.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    type Place,
    type PlaceId,
    selector,
    TargetStep,
} from "../../core/storage/place.js";
import { Pool } from "../../core/storage/pool.js";
import type { Run, ReadPool } from "../../core/storage/run.js";
import { InputSlot, type Slot, SlotUse, constantSlot, isTemporary } from "../../core/storage/slot.js";
import { base, lentSlots, type SlotAccess, whole } from "./slot-access.js";
import type { BodyRows } from "../../core/bodies/body.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { Operation, OperationRow, OperationId } from "../../core/operations/operation.js";
import type { SlotId } from "../../core/storage/slot.js";
import { is, type borrow, type origins, type mut, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";

// An operation at its time. `releases` says whether it releases a previous value before it stores.
export class Moment {
    readonly operation: Operation;
    readonly time: uint32;
    readonly releases: boolean;

    constructor(operation: Operation, time: uint32, releases: boolean) {
        this.operation = operation;
        this.time = time;
        this.releases = releases;
    }
}

// When a target reads what a nested expression names.
export interface ReadRule {
    // Whether the expression in the temporary still gives the same value when the operation takes it.
    settled(body: BodyRows, slot: SlotId, use: Moment): boolean;
    // The operation filled this temporary.
    fill(this: mut<this>, body: BodyRows, slot: SlotId, by: Moment): void;
    // The temporary is written at its use.
    nest(this: mut<this>, slot: SlotId): void;
    // What the operation can change, apart from the temporary with its result.
    run(this: mut<this>, body: BodyRows, by: Moment): void;
    // The scope ends, and the expression in the temporary is used after it.
    leave(this: mut<this>, body: BodyRows, slot: SlotId, scope: ScopeId): void;
}

export class Original implements ImplicitlyCopyable {
    readonly copy: OperationId;
    readonly place: PlaceId;
    readonly via: Run<OperationRow, ReadPool>;
    constructor(copy: OperationId, place: PlaceId, via: Run<OperationRow, ReadPool>) {
        this.copy = copy;
        this.place = place;
        this.via = via;
    }
}

export class Observation implements ImplicitlyCopyable {
    readonly producer: OperationId;
    readonly source: Original;
    constructor(producer: OperationId, source: Original) {
        this.producer = producer;
        this.source = source;
    }
}

export class Sources {
    private readonly code: borrow<Verified, code>;
    private readonly access: borrow<SlotAccess, access>;
    private readonly makers: origins<Fillers, code>;
    private readonly lent: Uint32Vector;
    private blocks: Uint32Vector;
    private offsets: Uint32Vector;
    private path: IdList<OperationRow>;

    constructor(code: Verified, access: SlotAccess) {
        this.code = code;
        this.access = access;
        this.makers = new Fillers(code.body);
        this.lent = lentSlots(code.body.rows);
        this.blocks = zeros(code.body.rows.operations.count());
        this.offsets = zeros(code.body.rows.operations.count());
        this.path = new IdList<OperationRow>();
        let walk = new BlockWalk(code.body);
        while (walk.more()) {
            const block = walk.next(code.body).block;
            for (let i: uint32 = 0; i < block.count; i += 1) {
                const id = code.body.operation(block, i);
                this.blocks.replace(id.position, block.first);
                this.offsets.replace(id.position, i);
            }
        }
    }

    private unchanged(slot: SlotId, id: OperationId): boolean {
        const op = this.code.body.row(id).operation;
        if (suspends(op) || is<Choose | Loop | Scope | Protect>(op)) {
            return false;
        }
        if (is<Write>(op) && this.lent.at(slot.position) !== 0) {
            return false;
        }
        const uses = this.code.uses(id);
        for (let i: uint32 = 0; i < uses.count; i += 1) {
            const use = this.code.use(this.code.at(uses, i));
            const transfer = use.action.same(useTake) || use.action.same(usePut);
            const changes = use.action.same(useChange) || use.access.mutable();
            if (changes || transfer) {
                const changed = base(this.code.body, use.subject);
                if (changed !== null && changed.same(slot)) {
                    return false;
                }
            }
            // A read loan can enter or leave its slot without changing its backing.
            const indirect = changes || (transfer && !(use.access.read() && is<Id<Slot>>(use.subject)));
            if (!indirect && !is<Call>(op)) {
                continue;
            }
            for (let j: uint32 = 0; j < use.support.count; j += 1) {
                const first = this.code.at(use.support, j);
                // A call may receive a change loan inside another input.
                if (!indirect && !this.code.support(first).access.mutable()) {
                    continue;
                }
                let next: SupportId | null = first;
                while (next !== null) {
                    const right = this.code.support(next);
                    const backing = base(this.code.body, right.backing);
                    if (backing !== null && backing.same(slot)) {
                        return false;
                    }
                    next = right.parent;
                }
            }
        }
        return true;
    }

    // The copy may read through the incoming right. It cannot keep a local
    // reborrow alive, or carry a loan in the value produced by the copy.
    private protectedRoot(from: OperationId, place: PlaceId, view: Place): boolean {
        const body: borrow<BodyRows> = this.code.body.rows;
        const root = view.root;
        const inputs = this.code.uses(from);
        let supported = false;
        let read = false;
        for (let j: uint32 = 0; j < inputs.count; j += 1) {
            const use = this.code.use(this.code.at(inputs, j));
            if (use.until.count !== 0) {
                return false;
            }
            if (use.support.count === 0) {
                continue;
            }
            if (!is<Id<Slot>>(root) || !use.action.same(useRead) || !use.access.read()) {
                return false;
            }
            for (let k: uint32 = 0; k < use.support.count; k += 1) {
                const right = this.code.support(this.code.at(use.support, k));
                const baseSlot = wholeSlot(body, right.backing);
                if (!right.at.same(place) || baseSlot === null || !baseSlot.same(root)) {
                    return false;
                }
                if (right.parent !== null || right.needsParent || right.through.count !== 0) {
                    return false;
                }
                supported = true;
                if (right.access.read()) {
                    read = true;
                }
            }
        }
        if (!is<Id<Slot>>(root)) {
            return true;
        }
        const slot = body.slots.at(root);
        if (slot.content.owned()) {
            return !supported;
        }
        if (!is<InputSlot>(slot.role) || view.steps.count === 0) {
            return false;
        }
        if (!slot.content.read() && !supported) {
            return false;
        }
        for (let i: uint32 = 0; i < view.steps.count; i += 1) {
            const step = body.steps.at(body.pool.at(view.steps, i));
            if (i === 0) {
                if (!is<TargetStep>(step)) {
                    return false;
                }
            } else if (!is<ArmStep | FieldStep>(step) && !(read && is<TargetStep | ElementStep>(step))) {
                return false;
            }
        }
        return true;
    }

    private stable(from: OperationId, to: OperationId, place: PlaceId): boolean {
        const body: borrow<BodyRows> = this.code.body.rows;
        const view = body.places.at(place);
        const root = view.root;
        if (!this.protectedRoot(from, place, view)) {
            return false;
        }
        const first = this.offsets.at(from.position);
        const end = this.offsets.at(to.position);
        const block = new Block(this.blocks.at(to.position), end + 1);
        for (let i = first + 1; i <= end; i += 1) {
            const by = body.operation(block, i);
            if (is<Id<Slot>>(root) && !this.unchanged(root, by)) {
                return false;
            }
            for (let k: uint32 = 0; k < view.steps.count; k += 1) {
                const step = body.steps.at(body.pool.at(view.steps, k));
                const index = selector(step);
                if (index !== null && !this.unchanged(index, by)) {
                    return false;
                }
            }
        }
        return true;
    }

    private previous(op: Operation, test: boolean, first: boolean): SlotId | null {
        if (is<Borrow>(op) && !test && first && op.access.read()) {
            return wholeSlot(this.code.body, op.place);
        }
        if (is<Widen>(op) && !test && !first && is<Id<Slot>>(op.value)) {
            return op.value;
        }
        if (!test || !is<Write>(op) || !is<Id<Slot>>(op.value)) {
            return null;
        }
        const to = wholeSlot(this.code.body, op.place);
        if (to === null) {
            return null;
        }
        const dest = this.code.body.slot(to);
        const src = this.code.body.slot(op.value);
        const role = dest.role;
        return is<SlotUse>(role) &&
            role.same(constantSlot) &&
            dest.type.same(src.type) &&
            dest.content.same(src.content)
            ? op.value
            : null;
    }

    observe(this: mut<Sources>, id: OperationId, use: Use, pool: mut<Pool<ReadPool>>): Observation | null {
        const op = this.code.body.row(id).operation;
        const test = is<Test | Compare>(op);
        if (!test && (!is<Call>(op) || !use.access.read() || use.until.count !== 0)) {
            return null;
        }
        let slot = whole(this.code.body, use.subject);
        if (slot === null) {
            return null;
        }
        const producer = this.makers.source(slot);
        if (producer === null) {
            return null;
        }
        this.path.clear();
        let before = this.offsets.at(id.position);
        while (slot !== null && this.access.sole(slot)) {
            const source = this.makers.source(slot);
            if (source === null || this.blocks.at(source.position) !== this.blocks.at(id.position)) {
                return null;
            }
            const offset = this.offsets.at(source.position);
            if (offset >= before) {
                return null;
            }
            before = offset;
            const row = this.code.body.row(source);
            const current = row.operation;
            if (is<Copy>(current)) {
                if (!row.origin.role.same(roleImplicitCopy) || !isTemporary(this.code.body.slot(slot))) {
                    return null;
                }
                if (!test && this.path.count() === 0) {
                    return null;
                }
                if (!this.stable(source, id, current.place)) {
                    return null;
                }
                this.path.reverse();
                return new Observation(producer, new Original(source, current.place, pool.run(this.path)));
            }
            if (!test && this.code.body.slot(slot).name !== null) {
                return null;
            }
            slot = this.previous(current, test, this.path.count() === 0);
            this.path.append(source);
        }
        return null;
    }
}
