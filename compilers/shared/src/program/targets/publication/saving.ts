import { Id } from "../../../base/identity/id.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import {
    Element as AtIndex,
    Cast,
    Conditional,
    type ExpressionKind,
    Call as Invoke,
    Projection,
    Read,
    TypeTest,
} from "../../../core/bodies/expressions.js";
import { filled, wholeSlot } from "../../../core/bodies/fillers.js";
import type { Child, OpenQuotation, OpenScalar, Pause } from "../../../core/bodies/links.js";
import { Choose, Cursor, type StatementKind, Traversal } from "../../../core/bodies/statements.js";
import { Acquire, BindingRef, Check, ExpressionRef, Point, StatementRef } from "../../../core/bodies/structure.js";
import type { Use, Verified } from "../../../core/bodies/verified.js";
import { Widen } from "../../../core/operations/build.js";
import { Call, type Target } from "../../../core/operations/call.js";
import { Bound } from "../../../core/operations/compute.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Copy, Write } from "../../../core/operations/transfer.js";
import type { Place } from "../../../core/storage/place.js";
import { CaptureSlot, type Slot, type SlotId, isTemporary } from "../../../core/storage/slot.js";
import { Error, type borrow, is, type uint32 } from "../../../platform/core.js";
import { rowAt, rowCount } from "../../../platform/list.js";
import { CopyValue, Lend, SelectOnly, StableInput } from "../control/events.js";
import { immediateInput } from "../control/homes.js";
import { borrowedCopy, crossed, plainFields, producedBacking, wholeBacking } from "../control/storage.js";
import { held, settled } from "./held.js";
import { insertion, type Observations } from "./observations.js";

// Two questions about one observed value. In which slot would it wait for its use? Does it have to wait there?

// The index that this check reads.
function checkedIndex(view: Observations, check: Point): SlotId | null {
    for (let i: uint32 = 0; i < view.points.count(check); i += 1) {
        const op = view.code.body.row(view.points.operation(check, i)).operation;
        if (is<Bound>(op) && is<Id<Place>>(op.index)) {
            const slot = wholeSlot(view.code.body, op.index);
            if (slot === null) {
                throw new Error("Expected a whole bound index");
            }
            return slot;
        }
    }
    return null;
}

// The parent reads a checked index again after the check.
function indexHome(view: Observations, child: Child): SlotId | null {
    const parent = child.take.node;
    if (!is<ExpressionRef>(parent)) {
        return null;
    }
    const row = rowAt(view.code.body.structure().expressions, parent.position);
    const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenQuotation | OpenScalar> = row.kind;
    if (is<Projection<Child>>(kind)) {
        return is<AtIndex<Child>>(kind.part) && kind.part.selector.expression.position === child.expression.position
            ? checkedIndex(view, kind.part.bounds)
            : null;
    }
    if (
        !is<Invoke<Child, Target>>(kind) ||
        !insertion(kind.target) ||
        rowAt(kind.inputs, 1).expression.position !== child.expression.position
    ) {
        return null;
    }
    for (let i: uint32 = 0; i < rowCount(row.site.phases); i += 1) {
        const index = is<Check>(rowAt(row.site.phases, i)) ? checkedIndex(view, new Point(parent, i)) : null;
        if (index !== null) {
            return index;
        }
    }
    return null;
}

// The parent keeps a subject, a traversed source and a tested value in the slot that its acquisition writes.
function acquiredHome(view: Observations, child: Child): SlotId | null {
    const tree = view.code.body.structure();
    const take = child.take;
    const parent = take.node;
    const position = child.expression.position;
    let traversal = false;
    if (is<StatementRef>(parent)) {
        const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, parent.position).kind;
        if (is<Traversal<Child, Pause, Point>>(kind)) {
            traversal =
                kind.source.expression.position === position ||
                (is<Cursor<Child>>(kind.protocol) && kind.protocol.advance.expression.position === position);
            if (!traversal) {
                return null;
            }
        } else if (
            !is<Choose<Child>>(kind) ||
            kind.subject.expression.position !== position ||
            view.subjects.at(position) !== 0
        ) {
            return null;
        }
    } else {
        const row = rowAt(tree.expressions, parent.position);
        if (!is<TypeTest<Child>>(row.kind) || !is<Acquire>(rowAt(row.site.phases, take.phase))) {
            return null;
        }
    }
    if (view.points.count(take) !== 1) {
        throw new Error("Missing subject acquisition");
    }
    const op = view.code.body.row(view.points.operation(take, 0)).operation;
    const slot = is<Write>(op) ? wholeSlot(view.code.body, op.place) : null;
    if (slot === null) {
        throw new Error("Missing subject storage");
    }
    // A traversal of a loan reads it where it is.
    return !traversal || view.code.body.slot(slot).content.owned() || view.homes.state(slot).suspended ? slot : null;
}

// A projection names the owner that this computed base supplies. A selector never supplies it, even when it has the
// same type as the base.
function baseHome(view: Observations, ref: ExpressionRef): SlotId | null {
    const tree = view.code.body.structure();
    const input = rowAt(tree.expressions, ref.position);
    if (is<Read | Projection<Child> | Cast<Child>>(input.kind)) {
        return null;
    }
    let current = ref;
    let place = view.points.place(current);
    while (place === null) {
        const parent = view.points.parent(current);
        if (!is<ExpressionRef>(parent)) {
            return null;
        }
        const row = rowAt(tree.expressions, parent.position);
        const base = is<Projection<Child>>(row.kind)
            ? row.kind.base
            : is<Cast<Child>>(row.kind)
              ? row.kind.value
              : null;
        if (base === null || base.expression.position !== current.position) {
            return null;
        }
        current = parent;
        place = view.points.place(current);
    }
    const root = view.code.body.place(place).root;
    return is<Id<Slot>>(root) ? producedBacking(view.code, view.points, view.makers, ref, root) : null;
}

// A synchronous reader with no surviving loan can use a fresh value at its original operand.
function readsTemporary(view: Observations, use: Use, maker: OperationId): boolean {
    const site = use.site;
    const loan = use.subject;
    if (!is<Id<OperationRow>>(site) || !is<Id<Slot>>(loan) || view.selected.index.job(view.number, site) !== null) {
        return false;
    }
    const code: borrow<Verified> = view.code;
    const call = code.body.row(site).operation;
    if (
        !is<Call>(call) ||
        immediateInput(view.program, view.selected, code, call, use) === null ||
        !code.reached(maker)
    ) {
        return false;
    }
    const instruction = code.body.row(maker);
    const op = instruction.operation;
    if (is<Copy>(op)) {
        return false;
    }
    const value = filled(code.body, instruction.operation);
    if (value === null || !isTemporary(code.body.slot(value)) || !isTemporary(code.body.slot(loan))) {
        return false;
    }
    const state = view.homes.state(value);
    const right = view.homes.state(loan);
    return (
        view.homes.consumers().at(value.position) === 1 &&
        view.homes.consumers().at(loan.position) === 1 &&
        state.stable &&
        !state.captured &&
        !state.suspended &&
        !state.escapes &&
        !state.partial &&
        !right.captured &&
        !right.suspended &&
        !right.escapes &&
        !right.partial &&
        !view.homes.required(value.position) &&
        !view.homes.required(loan.position) &&
        (!crossed(code, view.homes.outline, maker, site, view.points) ||
            settled(code, view.points, view.homes, maker, site))
    );
}

// The call can read the original of this copy.
function readsOriginal(view: Observations, source: OperationId, use: Use): boolean {
    const site = use.site;
    if (!is<Id<OperationRow>>(site) || view.selected.index.job(view.number, site) !== null) {
        return false;
    }
    const code: borrow<Verified> = view.code;
    const copy = code.body.row(source).operation;
    const call = code.body.row(site).operation;
    if (!is<Copy>(copy) || !is<Call>(call) || immediateInput(view.program, view.selected, code, call, use) === null) {
        return false;
    }
    const root = code.body.place(copy.place).root;
    return is<Id<Slot>>(root)
        ? !is<CaptureSlot>(code.body.slot(root).role) && !view.homes.state(root).captured
        : plainFields(code, copy.place, 0);
}

// Neither the value nor its loan waits past the call.
function standsInCall(view: Observations, child: Child, use: Use, base: SlotId | null): boolean {
    if (child.decision !== null) {
        return false;
    }
    const backing = wholeBacking(view.code, use);
    const slot = backing === null ? null : wholeSlot(view.code.body, backing);
    const maker = slot === null ? null : view.makers.source(slot);
    const conversion = child.convert;
    if (conversion === null) {
        return maker !== null && readsTemporary(view, use, maker);
    }
    if (view.points.count(conversion) !== 1) {
        return false;
    }
    const step = view.points.operation(conversion, 0);
    if (view.code.fails(step)) {
        return false;
    }
    const read = view.readSaves.at(child.expression.position);
    // The conversion makes a new value, and the call borrows that one: the text of present("x") as a string | null.
    if (maker !== null && maker.same(step)) {
        return read === 0 && readsTemporary(view, use, maker);
    }
    // The conversion turns the loan of the value into the loan that the call takes.
    const op = view.code.body.row(step).operation;
    const loan = use.subject;
    const value = read === 0 ? base : new Id<Slot>(read - 1);
    const source = value === null ? null : view.makers.source(value);
    return (
        value !== null &&
        source !== null &&
        view.code.body.slot(value).content.owned() &&
        is<Widen>(op) &&
        is<Id<Slot>>(loan) &&
        op.result.same(loan) &&
        readsTemporary(view, use, source)
    );
}

// A new value needs an address before it can be lent.
function lentHome(view: Observations, child: Child, use: Use): SlotId | null {
    const backing = wholeBacking(view.code, use);
    const slot = backing === null ? null : wholeSlot(view.code.body, backing);
    if (slot === null) {
        return null;
    }
    const choice = rowAt(view.code.body.structure().expressions, child.expression.position);
    if (
        view.code.body.slot(slot).content.owned() &&
        is<Conditional<Child>>(choice.kind) &&
        is<Lend>(view.action(choice.kind.yes.expression)) &&
        is<Lend>(view.action(choice.kind.no.expression))
    ) {
        return null;
    }
    return producedBacking(view.code, view.points, view.makers, child.expression, slot);
}

// A later end names the value that this expression produced. Two different results leave the choice to the use.
// A dropped result can move from one temporary to the next. The last one holds it.
export function producedHome(view: Observations, ref: ExpressionRef, dropped: boolean): SlotId | null {
    let result: SlotId | null = null;
    const row = rowAt(view.code.body.structure().expressions, ref.position);
    for (let i: uint32 = 0; i < rowCount(row.site.phases); i += 1) {
        const at = new Point(ref, i);
        for (let j: uint32 = 0; j < view.points.count(at); j += 1) {
            const id = view.points.operation(at, j);
            const slot = filled(view.code.body, view.code.body.row(id).operation);
            if (
                slot === null ||
                (!dropped && !view.homes.required(slot.position)) ||
                !view.code.reached(id) ||
                !view.code.body.slot(slot).type.same(row.type) ||
                !isTemporary(view.code.body.slot(slot))
            ) {
                continue;
            }
            if (!dropped && result !== null && !result.same(slot)) {
                return null;
            }
            result = slot;
        }
    }
    return result;
}

// The temporary that the handoff takes.
function takenHome(view: Observations, child: Child, use: Use, lent: SlotId | null): SlotId | StableInput | null {
    const site = use.site;
    const slot = use.subject;
    if (!is<Id<OperationRow>>(site) || !is<Id<Slot>>(slot)) {
        return lent;
    }
    const tree = view.code.body.structure();
    const row = rowAt(tree.expressions, child.expression.position);
    const root = is<Read>(row.kind) ? row.kind.root : null;
    if (is<BindingRef>(root) && rowAt(tree.bindings, root.position).slot.same(slot)) {
        return null;
    }
    const maker = view.makers.source(slot);
    if (maker === null) {
        // Several writes can supply one operand. Across a suspension the operand itself is the saved reference.
        return isTemporary(view.code.body.slot(slot)) && view.homes.state(slot).suspended ? slot : lent;
    }
    if (use.access.read() && is<Call>(view.code.body.row(site).operation)) {
        const source = borrowedCopy(view.code, view.makers, view.homes.consumers(), maker);
        if (source !== null) {
            const handoffs: borrow<Uint32Vector | null> = view.homes.delayed.handoffs;
            if (handoffs === null || handoffs.at(source.position) !== site.position + 1) {
                return lent ?? slot;
            }
            return readsOriginal(view, source, use) ? new StableInput() : null;
        }
    }
    return lent ?? (held(view.code, view.points, view.homes, maker, use) ? slot : null);
}

// Tests and single field reads finish at the use. Following a selector or
// passing a reference on to another consumer can extend that interval.
function finishesHere(view: Observations, ref: ExpressionRef, slot: SlotId): boolean {
    const parent = view.points.parent(ref);
    if (!is<ExpressionRef>(parent) || view.homes.required(slot.position)) {
        return false;
    }
    const state = view.homes.state(slot);
    if (
        state.captured ||
        state.escapes ||
        state.partial ||
        state.suspended ||
        !state.stable ||
        view.homes.consumers().at(slot.position) > 1
    ) {
        return false;
    }
    const row = rowAt(view.code.body.structure().expressions, parent.position);
    if (is<TypeTest<Child>>(row.kind)) {
        return true;
    }
    return (
        is<Projection<Child>>(row.kind) &&
        !is<AtIndex<Child>>(row.kind.part) &&
        row.kind.base.expression.position === ref.position &&
        !is<Lend | SelectOnly>(view.action(parent)) &&
        !view.selected.contents.containsLoan(row.type)
    );
}

// The slot in which this value waits for its use, or the proof that the use can read the original. The role of the child
// chooses the slot, and the first role that applies decides. Null when the expression can stand at its use.
export function savedIn(view: Observations, child: Child, direct: boolean): SlotId | StableInput | null {
    const ref = child.expression;
    const action = view.action(ref);
    const keys = view.points.takes(ref);
    const use = keys.count() === 1 ? view.code.use(keys.at(0)) : null;
    const lends = is<Lend>(action);
    const index = indexHome(view, child);
    if (index !== null && view.indexSource(index).position !== index.position) {
        return null;
    }
    const kept = acquiredHome(view, child) ?? index ?? (is<SelectOnly | Lend>(action) ? baseHome(view, ref) : null);
    if (
        direct &&
        ((use !== null && lends && index === null && standsInCall(view, child, use, kept)) ||
            (kept !== null && index === null && finishesHere(view, ref, kept)))
    ) {
        return producedHome(view, ref, false);
    }
    const taken =
        kept !== null || use === null ? kept : takenHome(view, child, use, lends ? lentHome(view, child, use) : null);
    const read = view.readSaves.at(ref.position);
    const waiting = is<Id<Slot>>(taken) ? taken : read === 0 ? null : new Id<Slot>(read - 1);
    if (waiting !== null && view.homes.required(waiting.position)) {
        return waiting;
    }
    return (
        producedHome(view, ref, false) ?? waiting ?? (is<StableInput>(taken) && is<CopyValue>(action) ? taken : null)
    );
}
