import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { expressionInputs } from "../../core/bodies/children.js";
import { wholeSlot } from "../../core/bodies/fillers.js";
import type { Constant } from "../../core/storage/constant.js";
import { type NamedElement, Unpack, UnpackList } from "../../core/operations/parts.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { ArmStep, type Place, type PlaceId } from "../../core/storage/place.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Call as InvokeValue, Read } from "../../core/bodies/expressions.js";
import { type Child, type Pause, type Structure } from "../../core/bodies/links.js";
import {
    Cursor as IteratorCalls,
    Destructure,
    PatternCheck,
    type StatementKind,
    Store,
    Traversal,
    Update,
} from "../../core/bodies/statements.js";
import { Acquire, BindingRef, Observe, Point, ProofOnly } from "../../core/bodies/structure.js";
import { PointUses } from "../../core/bodies/uses.js";
import type { Verified } from "../../core/bodies/verified.js";
import { Call, type Target } from "../../core/operations/call.js";
import { below, Bound, Not, Test as Presence } from "../../core/operations/compute.js";
import { Choose as Choice } from "../../core/operations/control.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import { binding, phase } from "./sites.js";

function previousOperand(code: Verified, points: PointUses, store: Store<Child>): boolean {
    const previous = store.previous;
    if (previous === null) {
        return true;
    }
    const tree = code.body.structure();
    const old = previous.old;
    if (points.count(old) !== 1 || points.count(store.install) > 1) {
        return false;
    }
    const observed = code.body.row(points.operation(old, 0)).operation;
    let place: PlaceId;
    let result: SlotId;
    if (is<Copy>(observed) && is<Observe>(phase(tree, old))) {
        place = observed.place;
        result = observed.result;
    } else if (is<Borrow>(observed) && is<Acquire>(phase(tree, old))) {
        place = observed.place;
        result = observed.result;
    } else {
        return false;
    }
    if (points.count(store.install) === 1) {
        const write = code.body.row(points.operation(store.install, 0)).operation;
        if (!is<Write>(write) || !write.place.same(place)) {
            return false;
        }
    }
    const inputs = expressionInputs(rowAt(tree.expressions, store.value.expression.position));
    if (rowCount(inputs) === 0) {
        return false;
    }
    const read = rowAt(tree.expressions, rowAt(inputs, 0).expression.position);
    const slot = rowAt(tree.bindings, previous.saved.position).slot;
    if (!is<Read>(read.kind) || !is<BindingRef>(read.kind.root) || !acquired(tree, read.kind.root, slot)) {
        return false;
    }
    if (slot.same(result)) {
        return true;
    }
    // The operator may take its implicit copy through a read loan.
    const at = new Point(old.node, old.phase + 1);
    if (!is<Copy>(observed) || !is<ProofOnly>(phase(tree, at)) || points.count(at) !== 1) {
        return false;
    }
    const loan = code.body.row(points.operation(at, 0)).operation;
    if (!is<Borrow>(loan) || !loan.access.read() || !loan.result.same(slot)) {
        return false;
    }
    const source = wholeSlot(code.body, loan.place);
    return source !== null && source.same(observed.result);
}

function replacement(code: Verified, points: PointUses, store: Store<Child>, writing: mut<Uint32Vector>): boolean {
    const condition = store.condition;
    if (condition === null) {
        return true;
    }
    if (
        points.count(condition.old) !== 1 ||
        points.count(condition.decision) !== 1 ||
        points.count(store.install) > 1
    ) {
        return false;
    }
    const observed = code.body.row(points.operation(condition.old, 0)).operation;
    const decision = points.operation(condition.decision, 0);
    const branch = code.body.row(decision).operation;
    if (!is<Choice>(branch)) {
        return false;
    }
    let place: PlaceId;
    let result: SlotId;
    if (is<Presence>(observed) && condition.presence) {
        place = observed.place;
        result = observed.result;
    } else if (is<Copy>(observed) && !condition.presence) {
        place = observed.place;
        result = observed.result;
    } else {
        return false;
    }
    const test = branch.test;
    if (is<Id<Place>>(test)) {
        const value = wholeSlot(code.body, test);
        if (value === null) {
            return false;
        }
        if (!value.same(result)) {
            if (!condition.presence || condition.old.phase + 2 !== condition.decision.phase) {
                return false;
            }
            const at = new Point(condition.old.node, condition.old.phase + 1);
            if (points.count(at) !== 1 || !is<Observe>(phase(code.body.structure(), at))) {
                return false;
            }
            const not = code.body.row(points.operation(at, 0)).operation;
            if (!is<Not>(not) || !not.result.same(value) || !is<Id<Place>>(not.operand)) {
                return false;
            }
            const input = wholeSlot(code.body, not.operand);
            if (input === null || !input.same(result)) {
                return false;
            }
        }
    }
    const retained = condition.when ? branch.no : branch.yes;
    if (retained.count !== 0) {
        return false;
    }
    const written = condition.when ? branch.yes : branch.no;
    for (let i: uint32 = 0; i < written.count; i += 1) {
        const id = code.body.operation(written, i);
        writing.replace(id.position, decision.position + 1);
    }
    // ordered propagates the arm through nested scopes before checking
    // the installation and the right child at their actual positions.
    if (points.count(store.install) === 0) {
        if (written.count === 0) {
            return false;
        }
        const last = code.body.operation(written, written.count - 1);
        return code.reached(last) && !code.completes(last);
    }
    const write = code.body.row(points.operation(store.install, 0)).operation;
    return is<Write>(write) && place.same(write.place);
}

function acquired(tree: Structure, target: BindingRef | null, slot: SlotId | null): boolean {
    if (target === null || slot === null) {
        return target === null && slot === null;
    }
    return binding(tree, target) && rowAt(tree.bindings, target.position).slot.same(slot);
}

// Match by the count and the source position. Statement numbering is
// independent of the order in which an instance visits its children.
class Deliveries {
    private checks: PairIndex;
    private matched: PairIndex;
    remaining: uint32;

    constructor() {
        this.checks = new PairIndex();
        this.matched = new PairIndex();
        this.remaining = 0;
    }

    add(this: mut<Deliveries>, code: Verified, points: PointUses, check: PatternCheck<Child>, index: uint32): boolean {
        const delivery = check.delivery;
        if (delivery === null) {
            return true;
        }
        const tree = code.body.structure();
        const row = rowAt(tree.expressions, check.limit.expression.position);
        if (
            !is<Read>(row.kind) ||
            !is<BindingRef>(row.kind.root) ||
            points.count(check.check) !== 1 ||
            points.count(delivery.acquire) !== 1
        ) {
            return false;
        }
        const bound = code.body.row(points.operation(check.check, 0)).operation;
        if (!is<Bound>(bound) || !is<Id<Place>>(bound.length)) {
            return false;
        }
        const count = wholeSlot(code.body, bound.length);
        if (count === null || !acquired(tree, row.kind.root, count)) {
            return false;
        }
        const take = code.body.row(points.operation(delivery.acquire, 0)).operation;
        if (!is<Move>(take) || !acquired(tree, delivery.binding, take.result)) {
            return false;
        }
        const place = code.body.place(take.place);
        const root = place.root;
        if (!is<Id<Slot>>(root) || !acquired(tree, delivery.staged, root) || place.steps.count > 1) {
            return false;
        }
        if (place.steps.count === 1) {
            const arm = code.body.step(code.body.at(place.steps, 0));
            if (!is<ArmStep>(arm) || !arm.type.same(code.body.slot(take.result).type)) {
                return false;
            }
        }
        this.remaining += 1;
        return this.checks.insert(count.position, check.index, index) === null;
    }

    accepts(
        this: mut<Deliveries>,
        tree: Structure,
        count: SlotId | null,
        element: NamedElement,
        part: BindingRef,
        statement: uint32,
    ): boolean {
        if (!acquired(tree, part, element.slot)) {
            return false;
        }
        if (count === null) {
            return true;
        }
        const at = this.checks.lookup(count.position, element.position);
        if (at === null) {
            return true;
        }
        if (this.matched.insert(count.position, element.position, at) !== null) {
            return false;
        }
        const row = rowAt(tree.statements, at);
        if (!is<PatternCheck<Child>>(row.kind)) {
            return false;
        }
        const delivery = row.kind.delivery;
        if (
            delivery === null ||
            delivery.staged.position !== part.position ||
            delivery.binding.position === part.position
        ) {
            return false;
        }
        const declaration = rowAt(tree.bindings, delivery.binding.position).declaration;
        this.remaining -= 1;
        return (
            declaration !== null && declaration.owner.serial === tree.owner.serial && declaration.position === statement
        );
    }
}

function pattern(
    code: Verified,
    points: PointUses,
    kind: Destructure<Child>,
    deliveries: mut<Deliveries>,
    statement: uint32,
): boolean {
    const tree = code.body.structure();
    const take = kind.source.take;
    if (points.count(take) !== 1) {
        return false;
    }
    const op = code.body.row(points.operation(take, 0)).operation;
    if (is<Unpack>(op)) {
        if (kind.count !== null || kind.skipped !== null || rowCount(kind.parts) !== op.parts.count) {
            return false;
        }
        for (let i: uint32 = 0; i < op.parts.count; i += 1) {
            const part = rowAt(kind.parts, i);
            const field = part.field;
            if (
                part.rest ||
                field === null ||
                field !== i ||
                !acquired(tree, part.binding, code.body.at(op.parts, i))
            ) {
                return false;
            }
        }
        return true;
    }
    if (
        !is<UnpackList>(op) ||
        !acquired(tree, kind.count, op.count) ||
        !acquired(tree, kind.skipped, op.others.skipped)
    ) {
        return false;
    }
    const tail = op.others.tail;
    let width = op.width;
    if (tail !== null) {
        width += 1;
    }
    if (rowCount(kind.parts) !== width) {
        return false;
    }
    let next: uint32 = 0;
    for (let i: uint32 = 0; i < op.width; i += 1) {
        const part = rowAt(kind.parts, i);
        const field = part.field;
        if (part.rest || field === null || field !== i) {
            return false;
        }
        if (part.binding !== null) {
            if (next >= op.named.count) {
                return false;
            }
            const element = code.body.element(code.body.at(op.named, next));
            if (element.position !== i || !deliveries.accepts(tree, op.count, element, part.binding, statement)) {
                return false;
            }
            next += 1;
        }
    }
    if (tail !== null) {
        const rest = rowAt(kind.parts, op.width);
        if (!rest.rest || rest.field !== null || !acquired(tree, rest.binding, tail)) {
            return false;
        }
    }
    return next === op.named.count;
}

// A cursor is initialized by the iterator call, then borrowed on each
// request. Neither the iterable backing nor the current item is that cursor.
function cursorStorage(code: Verified, points: PointUses, source: Child, advance: Child): boolean {
    const tree = code.body.structure();
    const make = rowAt(tree.expressions, source.expression.position);
    const step = rowAt(tree.expressions, advance.expression.position);
    if (
        !is<InvokeValue<Child, Target>>(make.kind) ||
        !is<InvokeValue<Child, Target>>(step.kind) ||
        !is<Acquire>(phase(tree, source.take)) ||
        points.count(source.take) !== 1 ||
        points.count(make.kind.invoke) !== 1
    ) {
        return false;
    }
    const created = code.body.row(points.operation(make.kind.invoke, 0)).operation;
    const write = code.body.row(points.operation(source.take, 0)).operation;
    const receiver = step.kind.receiver;
    if (
        !is<Call>(created) ||
        !is<Write>(write) ||
        !is<Id<Slot>>(write.value) ||
        receiver === null ||
        !receiver.mode.mutable()
    ) {
        return false;
    }
    const result = created.result;
    const destination = wholeSlot(code.body, write.place);
    const location = points.place(receiver.expression);
    const read = rowAt(tree.expressions, receiver.expression.position);
    if (
        result === null ||
        !write.value.same(result) ||
        destination === null ||
        location === null ||
        !is<Read>(read.kind) ||
        !is<BindingRef>(read.kind.root)
    ) {
        return false;
    }
    const root = wholeSlot(code.body, location);
    return root !== null && root.same(destination) && acquired(tree, read.kind.root, destination);
}

export function validDeliveries(code: Verified, points: PointUses, writing: mut<Uint32Vector>): boolean {
    const tree = code.body.structure();
    let deliveries = new Deliveries();
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const row = rowAt(tree.statements, i);
        if (is<PatternCheck<Child>>(row.kind) && !deliveries.add(code, points, row.kind, i)) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, i).kind;
        if (is<PatternCheck<Child>>(kind)) {
            if (points.count(kind.check) !== 1) {
                return false;
            }
            const op = code.body.row(points.operation(kind.check, 0)).operation;
            if (!is<Bound>(op) || !op.comparison.same(below) || !is<Id<Constant>>(op.index)) {
                return false;
            }
        } else if (is<Update<Child>>(kind)) {
            if (points.count(kind.old) !== 1) {
                return false;
            }
            const copy = code.body.row(points.operation(kind.old, 0)).operation;
            if (!is<Copy>(copy) || !acquired(tree, kind.saved, copy.result)) {
                return false;
            }
        } else if (is<Traversal<Child, Pause, Point>>(kind) && is<IteratorCalls<Child>>(kind.protocol)) {
            const advance = kind.protocol.advance;
            const test = advance.decision;
            if (test === null || points.count(test) !== 1 || !cursorStorage(code, points, kind.source, advance)) {
                return false;
            }
            const choice = code.body.row(points.operation(test, 0)).operation;
            if (!is<Choice>(choice) || choice.yes.count !== 1 || points.count(kind.exhausted) !== 1) {
                return false;
            }
            if (!code.body.operation(choice.yes, 0).same(points.operation(kind.exhausted, 0))) {
                return false;
            }
        } else if (is<Destructure<Child>>(kind) && !pattern(code, points, kind, deliveries, i)) {
            return false;
        } else if (
            is<Store<Child>>(kind) &&
            (!previousOperand(code, points, kind) || !replacement(code, points, kind, writing))
        ) {
            return false;
        }
    }
    return deliveries.remaining === 0;
}
