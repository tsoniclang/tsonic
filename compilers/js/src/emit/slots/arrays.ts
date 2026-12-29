import type { Body } from "@core/bodies/body";
import type { StorageUses } from "@program/targets/selection/storage";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { wholeSlot } from "@core/bodies/fillers";
import { LoopBody } from "@core/bodies/release";
import { ArrayBuild, ArrayFill } from "@core/operations/build";
import { Call } from "@core/operations/call";
import { Arithmetic, Bound, Compare, Convert } from "@core/operations/compute";
import { Loop, Scope } from "@core/operations/control";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { Borrow, Copy, Pin, Unpin, Write } from "@core/operations/transfer";
import type { Block } from "@core/storage/block";
import { type Constant, ScalarConstant } from "@core/storage/constant";
import { ElementStep, type Place, type PlaceId, TargetStep } from "@core/storage/place";
import { isLocal, type Slot, type SlotId } from "@core/storage/slot";
import { domainUInt32, type NumericDomain } from "@names/declarations/standard";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { opAdd } from "@syntax/tokens/operators";
import { MachineTarget, ListAction, listPush } from "@core/operations/machine";
import { relationLess } from "@types/domains/operators";
import { ArrayShape, ListShape, NumberShape } from "../../layout/model/shape.js";
import type { Source } from "../frame/source.js";

// Flatten lexical blocks only. A choice, a nested loop or an exception
// boundary remains a single instruction and cannot match a straight fill.
export function scan(source: Source, block: Block, result: mut<IdList<OperationRow>>): void {
    const body: borrow<Body> = source.code.body;
    for (let i: uint32 = 0; i < block.count; i += 1) {
        const id = body.operation(block, i);
        const op = body.row(id).operation;
        if (is<Scope>(op)) {
            scan(source, op.body, result);
        } else {
            result.append(id);
        }
    }
}

function number(source: Source, id: Id<Constant>): uint32 | null {
    const value = source.program.value(id);
    if (!is<ScalarConstant>(value)) {
        return null;
    }
    const domain = value.value.kind.domain();
    return domain !== null && domain.same(domainUInt32) ? value.value.bits.word3 : null;
}

export function direct(source: Source, place: PlaceId, owner: SlotId): boolean {
    const slot = wholeSlot(source.code.body, place);
    if (slot !== null) {
        return slot.same(owner);
    }
    const row = source.place(place);
    const root = row.root;
    if (!is<Id<Slot>>(root) || row.steps.count !== 1) {
        return false;
    }
    if (!is<TargetStep>(source.code.body.step(source.code.body.at(row.steps, 0)))) {
        return false;
    }
    const original = source.named(root);
    if (original === null) {
        return false;
    }
    const base = wholeSlot(source.code.body, original);
    return base !== null && base.same(owner);
}

// Only the induction variable itself can be read in the comparison and step.
function testCount(source: Source, id: OperationId, loop: Loop, index: SlotId): uint32 | null {
    const guard = source.header(id);
    if (guard === null || !is<LoopBody>(guard.phase) || loop.body.count !== 2) {
        return null;
    }
    const rows: borrow<Body> = source.code.body;
    const head = rows.row(rows.operation(loop.body, 0)).operation;
    if (!is<Scope>(head) || head.body.count !== 3) {
        return null;
    }
    const read = rows.row(rows.operation(head.body, 0)).operation;
    const compare = rows.row(rows.operation(head.body, 1)).operation;
    if (!is<Copy>(read) || !direct(source, read.place, index) || !is<Compare>(compare)) {
        return null;
    }
    const limit = compare.right;
    if (!is<Id<Constant>>(limit) || !compare.relation.same(relationLess)) {
        return null;
    }
    const left = compare.left;
    if (!is<Id<Place>>(left) || !direct(source, left, read.result)) {
        return null;
    }
    return unitAdvance(source, loop, index, domainUInt32) ? number(source, limit) : null;
}

export function unitAdvance(source: Source, loop: Loop, index: SlotId, domain: NumericDomain): boolean {
    const rows: borrow<Body> = source.code.body;
    let step = new IdList<OperationRow>();
    scan(source, loop.step, step);
    if (step.count() !== 4) {
        return false;
    }
    const loan = rows.row(step.at(0)).operation;
    const get = rows.row(step.at(1)).operation;
    const add = rows.row(step.at(2)).operation;
    const put = rows.row(step.at(3)).operation;
    if (
        !is<Borrow>(loan) ||
        !direct(source, loan.place, index) ||
        !is<Copy>(get) ||
        !direct(source, get.place, index)
    ) {
        return false;
    }
    if (!is<Arithmetic>(add) || !add.operator.same(opAdd) || add.fails || !add.domain.same(domain)) {
        return false;
    }
    const previous = add.left;
    const by = add.right;
    if (!is<Id<Place>>(previous) || !direct(source, previous, get.result) || !is<Id<Constant>>(by)) {
        return false;
    }
    const one = source.program.value(by);
    if (!is<ScalarConstant>(one) || one.value.bits.word3 !== 1) {
        return false;
    }
    if (!is<Write>(put) || !direct(source, put.place, index)) {
        return false;
    }
    const value = put.value;
    return is<Id<Slot>>(value) && value.same(add.result);
}

function privateNumber(source: Source, id: PlaceId, owner: SlotId): boolean {
    const place = source.place(id);
    const slot = place.root;
    if (!is<Id<Slot>>(slot) || place.steps.count > 1) {
        return false;
    }
    if (place.steps.count === 1 && !is<TargetStep>(source.code.body.step(source.code.body.at(place.steps, 0)))) {
        return false;
    }
    return !slot.same(owner) && is<NumberShape>(source.layout.shapes.at(source.slot(slot).type));
}

// The only read of the new storage in the body is the immediate loan for
// add, or the checked indexed destination of the final first write.
function fills(source: Source, loop: Loop, owner: SlotId, index: SlotId, list: boolean): OperationId | null {
    const rows: borrow<Body> = source.code.body;
    const block = rows.row(rows.operation(loop.body, 1)).operation;
    if (!is<Scope>(block)) {
        return null;
    }
    let body = new IdList<OperationRow>();
    scan(source, block.body, body);
    if (body.count() < 2) {
        return null;
    }
    const last = body.at(body.count() - 1);
    const store = rows.row(last).operation;
    if (list) {
        const loan = rows.row(body.at(0)).operation;
        if (!is<Borrow>(loan) || !direct(source, loan.place, owner) || !is<Call>(store)) {
            return null;
        }
        const target = store.target;
        if (
            !is<MachineTarget>(target) ||
            !is<ListAction>(target.operation) ||
            !listPush.same(target.operation.action) ||
            store.inputs.count !== 2
        ) {
            return null;
        }
        const dest = rows.taken(rows.at(store.inputs, 0));
        if (!is<Id<Slot>>(dest) || !dest.same(loan.result)) {
            return null;
        }
    } else {
        const get = rows.row(body.at(0)).operation;
        if (!is<Copy>(get) || !direct(source, get.place, index) || !is<Write>(store)) {
            return null;
        }
        const place = source.place(store.place);
        const root = place.root;
        if (!is<Id<Slot>>(root) || !root.same(owner) || place.steps.count !== 1) {
            return null;
        }
        const elem = rows.step(rows.at(place.steps, 0));
        if (!is<ElementStep>(elem)) {
            return null;
        }
        const key = elem.index;
        if (!is<Id<Slot>>(key) || !key.same(get.result)) {
            return null;
        }
    }
    for (let k: uint32 = 1; k + 1 < body.count(); k += 1) {
        const op = rows.row(body.at(k)).operation;
        if (is<Copy>(op) && privateNumber(source, op.place, owner)) {
            continue;
        }
        if (is<Arithmetic>(op) && !op.fails) {
            continue;
        }
        if (is<Convert>(op) && !op.fails) {
            continue;
        }
        if (!list && is<Bound | Pin | Unpin>(op)) {
            continue;
        }
        return null;
    }
    return last;
}

// Is this loop an exact build? The two answers are indexed by the original
// allocation and the single insertion. No length is inferred from capacity.
export class ExactBuilds {
    private lengths: Uint32Vector;
    private indices: Uint32Vector;

    constructor(source: Source) {
        const rows: borrow<Body> = source.code.body;
        this.lengths = zeros(rows.operationCount());
        this.indices = zeros(rows.operationCount());
        let order = new IdList<OperationRow>();
        scan(source, rows.root, order);
        for (let i: uint32 = 3; i < order.count(); i += 1) {
            const id = order.at(i);
            const loop = rows.row(id).operation;
            if (!is<Loop>(loop) || !source.code.reached(id)) {
                continue;
            }
            this.exact(source, order, i, loop);
        }
    }

    private exact(this: mut<ExactBuilds>, source: Source, order: IdList<OperationRow>, i: uint32, loop: Loop): void {
        const rows: borrow<Body> = source.code.body;
        const init = rows.row(order.at(i - 1)).operation;
        if (!is<Write>(init)) {
            return;
        }
        const zero = init.value;
        const index = wholeSlot(rows, init.place);
        if (index === null || !isLocal(source.slot(index)) || !is<Id<Constant>>(zero)) {
            return;
        }
        const first = number(source, zero);
        if (first === null || first !== 0) {
            return;
        }
        const n = testCount(source, order.at(i), loop, index);
        if (n === null || n === 0) {
            return;
        }
        let j = i - 2;
        while (j > 1) {
            const other = rows.row(order.at(j)).operation;
            if (!is<Write>(other) || !is<Id<Constant>>(other.value)) {
                break;
            }
            const slot = wholeSlot(rows, other.place);
            if (
                slot === null ||
                !isLocal(source.slot(slot)) ||
                !is<NumberShape>(source.layout.shapes.at(source.slot(slot).type))
            ) {
                return;
            }
            j -= 1;
        }
        const allocation = order.at(j - 1);
        const build = rows.row(allocation).operation;
        const bind = rows.row(order.at(j)).operation;
        if (!is<Write>(bind)) {
            return;
        }
        const owner = wholeSlot(rows, bind.place);
        const value = bind.value;
        if (
            owner === null ||
            !isLocal(source.slot(owner)) ||
            !source.slot(owner).content.owned() ||
            !is<Id<Slot>>(value)
        ) {
            return;
        }
        const type = source.slot(owner).type;
        if (source.layout.releasing.has(type)) {
            return;
        }
        const shape = source.layout.shapes.at(type);
        const list = is<ListShape>(shape);
        if (is<ListShape>(shape)) {
            if (!is<ArrayBuild>(build) || !build.result.same(value) || build.elements.count !== 0) {
                return;
            }
            const storage: borrow<StorageUses> = source.layout.storage;
            const group = storage.group(source.layout.inputs.node(source.body, owner));
            const needs = storage.needs(group);
            if (needs === null || !needs.lengthChange || needs.capacity || needs.removal || needs.changeProjection) {
                return;
            }
            if (!is<NumberShape>(source.layout.shapes.at(shape.element))) {
                return;
            }
        } else if (is<ArrayShape>(shape)) {
            if (
                !is<ArrayFill>(build) ||
                !build.result.same(value) ||
                shape.length !== n ||
                shape.half ||
                shape.packed
            ) {
                return;
            }
            if (!is<NumberShape>(source.layout.shapes.at(shape.element))) {
                return;
            }
        } else {
            return;
        }
        const store = fills(source, loop, owner, index, list);
        if (store === null) {
            return;
        }
        this.lengths.replace(allocation.position, n);
        if (list) {
            this.indices.replace(store.position, index.position + 1);
        }
    }

    length(id: OperationId): uint32 {
        return this.lengths.at(id.position);
    }
    index(id: OperationId): SlotId | null {
        const n = this.indices.at(id.position);
        return n === 0 ? null : new Id<Slot>(n - 1);
    }
}
