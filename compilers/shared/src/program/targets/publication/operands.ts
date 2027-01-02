import { Id } from "../../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { expressionInputs } from "../../../core/bodies/children.js";
import {
    type ExpressionKind,
    Call as Invoke,
    Literal,
    Prefix,
    Projection,
    Read,
} from "../../../core/bodies/expressions.js";
import { filled, wholeSlot } from "../../../core/bodies/fillers.js";
import type { Child, OpenQuotation, OpenScalar, Pause } from "../../../core/bodies/links.js";
import { Cursor, Evaluate, type StatementKind, Traversal } from "../../../core/bodies/statements.js";
import {
    BindingRef,
    ExpressionRef,
    type Occurrence,
    Point,
    StatementRef,
    sameNode,
} from "../../../core/bodies/structure.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import { type Use as ProofUse, type Verified, slotOf, useTake } from "../../../core/bodies/verified.js";
import { Call, type Target } from "../../../core/operations/call.js";
import { Advance, Element, Scalar } from "../../../core/operations/control.js";
import { MachineTarget } from "../../../core/operations/machine.js";
import type { OperationRow } from "../../../core/operations/operation.js";
import { Copy, Write } from "../../../core/operations/transfer.js";
import { CallSignature } from "../../../core/storage/signature.js";
import { type Slot, type SlotId, isTemporary } from "../../../core/storage/slot.js";
import { Error, type borrow, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { type List, appendRow, createList, popRow, rowAt, rowCount } from "../../../platform/list.js";
import type { Program } from "../../rows/program.js";
import { InstanceKey, RequirementKey, OverloadKey } from "../../../core/storage/key.js";
import { Declared, type InputHome, type Invocation, type Target as PublishedTarget } from "../control/bodies.js";
import {
    type Access,
    type Activation,
    Backing,
    CopyValue,
    Deferred,
    Immediate,
    ItemDelivery,
    Lend,
    MoveValue,
    Operand,
    SelectOnly,
    Separation,
    Simultaneous,
    StableInput,
    type Support,
    Use,
    UsePoints,
} from "../control/events.js";
import { jointActivation, separated, unchangedElements, unchangedSource, wholeBacking } from "../control/storage.js";
import { type Observations, translated } from "./observations.js";
import { producedHome, savedIn } from "./saving.js";
import { choiceSource } from "../selection/sources.js";
import { type PassingMode, readPassing } from "../../../types/rows/type-rows.js";

// One published use of a value: how it is taken, from where, when, and in which home it waits.

function discarded(view: Observations, ref: ExpressionRef): boolean {
    const tree = view.code.body.structure();
    let current = ref;
    while (true) {
        const parent = view.points.parent(current);
        if (is<StatementRef>(parent)) {
            return is<Evaluate<Child>>(rowAt(tree.statements, parent.position).kind);
        }
        const row = rowAt(tree.expressions, parent.position);
        if (!is<Prefix<Child>>(row.kind)) {
            return false;
        }
        if (row.kind.result.expression.position !== current.position) {
            return true;
        }
        current = parent;
    }
}

function observation(view: Observations, ref: ExpressionRef, slot: SlotId | null, discarded: boolean): Point {
    if (slot !== null && discarded) {
        const maker = view.makers.source(slot);
        if (maker !== null && view.homes.required(slot.position) && view.code.reached(maker)) {
            // Completion can end this very result before a later Observe.
            const at = view.code.body.structure().link(maker).point;
            if (sameNode(at.node, ref)) {
                return at;
            }
        }
    }
    return view.points.observed(ref);
}

// A home that cleanup needs and that no use supplies.
export function missingSupply(view: Observations, inputs: List<InputHome>): BindingRef | null {
    const tree = view.code.body.structure();
    let provided = zeros(view.homes.slots.count());
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < provided.count(); i += 1) {
        const slot = new Id<Slot>(view.homes.slots.at(i));
        // An index that reads its unchanged variable has that variable as its home.
        if (view.homes.required(slot.position) && view.indexSource(slot).same(slot)) {
            count += 1;
            provided.replace(i, 1);
        }
    }
    for (let i: uint32 = 0; i < rowCount(inputs); i += 1) {
        const id = rowAt(inputs, i).home.position;
        if (provided.at(id) !== 0) {
            provided.replace(id, 0);
            count -= 1;
        }
    }
    for (let i: uint32 = 0; count !== 0 && i < rowCount(tree.expressions); i += 1) {
        const ref = new ExpressionRef(tree.owner, i);
        const saved = useOf(view, view.points.edge(ref)).save;
        if (saved !== null && provided.at(saved.position) !== 0) {
            provided.replace(saved.position, 0);
            count -= 1;
        }
    }
    for (let i: uint32 = 0; count !== 0 && i < provided.count(); i += 1) {
        if (provided.at(i) !== 0) {
            return new BindingRef(view.owner, i);
        }
    }
    return null;
}

// The update holds its place from the read of the old value to the write, so nothing changes that value in between.
// Only a frame needs it in a home of its own.
export function heldUpdate(view: Observations, saved: BindingRef | null): BindingRef | null {
    if (saved === null) {
        throw new Error("Missing verified update snapshot");
    }
    const slot = rowAt(view.code.body.structure().bindings, saved.position).slot;
    return view.homes.state(slot).suspended ? view.binding(slot) : null;
}

function activationOf(view: Observations, child: Child, use: ProofUse): Activation {
    const subject = use.subject;
    const site = use.site;
    const parent = view.points.parent(child.expression);
    if (
        !is<Id<Slot>>(subject) ||
        !is<Id<OperationRow>>(site) ||
        !is<ExpressionRef>(parent) ||
        view.makers.waitingLoan(subject) === null
    ) {
        return new Immediate();
    }
    const op = view.code.body.row(site).operation;
    const row = rowAt(view.code.body.structure().expressions, parent.position);
    const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenQuotation | OpenScalar> = row.kind;
    if (!is<Call>(op) || !is<Invoke<Child, Target>>(kind)) {
        return new Immediate();
    }
    const offset: uint32 = kind.receiver === null ? 0 : 1;
    let index = op.inputs.count;
    for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
        const slot = view.code.body.taken(view.code.body.at(op.inputs, i));
        if (is<Id<Slot>>(slot) && slot.same(subject)) {
            index = i;
        }
    }
    if (index === op.inputs.count) {
        return new Immediate();
    }
    let joint = createList<ExpressionRef>();
    for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
        if (index === i || jointActivation(view.code, view.makers, site, index, i)) {
            const receiver = kind.receiver;
            const ref = i === 0 && receiver !== null ? receiver.expression : rowAt(kind.inputs, i - offset).expression;
            appendRow(joint, view.local(ref));
        }
    }
    if (rowCount(joint) > 1) {
        return new Simultaneous(move(joint));
    }
    if (index + 1 < op.inputs.count) {
        return new Deferred(view.local(rowAt(kind.inputs, rowCount(kind.inputs) - 1).expression));
    }
    return new Immediate();
}

// Selecting a field does not itself consume the loan returned by
// the base. Preserve its roots without copying rights of its fields.
function baseSupport(view: Observations, ref: ExpressionRef, slot: SlotId): List<Support> {
    const parent = view.points.parent(ref);
    if (is<ExpressionRef>(parent)) {
        const row = rowAt(view.code.body.structure().expressions, parent.position);
        if (is<Projection<Child>>(row.kind) && sameNode(row.kind.base.expression, ref)) {
            if (!view.code.body.slot(slot).content.owned()) {
                return view.supports(slot, true);
            }
        }
    }
    return createList<Support>();
}

function literalEscapes(view: Observations, ref: ExpressionRef, action: Access): boolean {
    if (!is<Lend>(action) || !is<Literal>(rowAt(view.code.body.structure().expressions, ref.position).kind)) {
        return false;
    }
    const keys = view.points.takes(ref);
    for (let i: uint32 = 0; i < keys.count(); i += 1) {
        const slot = slotOf(view.code, view.code.use(keys.at(i)).subject);
        if (slot === null || view.selected.lifetimes.escapes(view.selected.loans.nodes.slot(view.number, slot))) {
            return true;
        }
    }
    return keys.count() === 0;
}

export function itemDelivery(view: Observations, deliver: Point): ItemDelivery {
    const node = deliver.node;
    const tree = view.code.body.structure();
    const point = view.point(deliver);
    if (!is<StatementRef>(node) || view.points.count(deliver) !== 1) {
        throw new Error("Missing traversal delivery");
    }
    const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, node.position).kind;
    const write = view.code.body.row(view.points.operation(deliver, 0)).operation;
    if (!is<Traversal<Child, Pause, Point>>(kind) || !is<Write>(write) || kind.deliver.phase !== deliver.phase) {
        throw new Error("Invalid traversal delivery");
    }
    const item = wholeSlot(view.code.body, write.place);
    if (item === null || !item.same(rowAt(tree.bindings, kind.item.position).slot)) {
        throw new Error("Traversal delivers to another binding");
    }
    // A cursor is a separate value. Prove stability on the receiver
    // that supplied it, never on the cursor that next() changes.
    let stable =
        is<Cursor<Child>>(kind.protocol) &&
        unchangedSource(view.code, view.points, view.selected, view.number, kind.source);
    let scalar = false;
    for (let i: uint32 = 0; i < view.points.count(kind.request); i += 1) {
        const request = view.points.operation(kind.request, i);
        const op = view.code.body.row(request).operation;
        if (is<Advance>(op)) {
            scalar = is<Scalar>(op.item);
            stable =
                scalar ||
                (is<Element>(op.item) &&
                    unchangedElements(view.code, view.homes.outline, view.selected, view.number, request));
        }
    }
    if (!view.code.body.slot(item).content.owned()) {
        return new ItemDelivery(point, stable, new Lend());
    }
    const input = write.value;
    if (scalar || !is<Id<Slot>>(input) || is<Copy>(view.makers.only(input))) {
        return new ItemDelivery(point, stable, new CopyValue());
    }
    return new ItemDelivery(point, stable, new MoveValue());
}

// A target may emit a saved observation as a statement. An earlier
// call, including one nested inside an infallible computation, has to
// finish before that statement. No effect belongs to an untaken arm.
function observationEffect(code: Verified, points: PointUses, ref: ExpressionRef): boolean {
    const tree = code.body.structure();
    if (is<Read>(rowAt(tree.expressions, ref.position).kind)) {
        return false;
    }
    let pending = createList<ExpressionRef>();
    appendRow(pending, ref);
    while (rowCount(pending) !== 0) {
        const current = popRow(pending);
        const row = rowAt(tree.expressions, current.position);
        for (let i: uint32 = 0; i < rowCount(row.site.phases); i += 1) {
            const at = new Point(current, i);
            for (let j: uint32 = 0; j < points.count(at); j += 1) {
                const id = points.operation(at, j);
                if (code.reached(id) && (code.fails(id) || is<Call>(code.body.row(id).operation))) {
                    return true;
                }
            }
        }
        const children = expressionInputs(row);
        for (let i: uint32 = 0; i < rowCount(children); i += 1) {
            appendRow(pending, rowAt(children, i).expression);
        }
    }
    return false;
}

function beforeSavedOperand(code: Verified, points: PointUses, ref: ExpressionRef): SlotId | null {
    const row = rowAt(code.body.structure().expressions, ref.position);
    const observed = points.observed(ref);
    for (let i = observed.phase + 1; i !== 0; i -= 1) {
        const at = new Point(ref, i - 1);
        for (let j = points.count(at); j !== 0; j -= 1) {
            const id = points.operation(at, j - 1);
            const slot = filled(code.body, code.body.row(id).operation);
            if (
                slot !== null &&
                code.reached(id) &&
                isTemporary(code.body.slot(slot)) &&
                code.body.slot(slot).type.same(row.type) &&
                code.body.slot(slot).content.owned()
            ) {
                return slot;
            }
        }
    }
    const choice = choiceSource(code, points, ref);
    return choice !== null && code.body.slot(choice.slot).type.same(row.type) ? choice.slot : null;
}

// A writer can emit a nested save before returning an inline expression.
// In f().a() + g().b(), saving g() must not move it ahead of a().
// Inspect only later subtrees. A save induced by ordering already has
// a natural save in the same subtree, so the ordinary use is sufficient.
export function savesWithin(view: Observations, known: mut<Uint32Vector>, use: Use): boolean {
    if (use.save !== null) {
        return true;
    }
    const tree = view.code.body.structure();
    const root = new ExpressionRef(tree.owner, use.expression.position);
    const state = known.at(root.position);
    if (state !== 0) {
        return state === 2;
    }
    if (is<Read | Literal>(rowAt(tree.expressions, root.position).kind)) {
        return false;
    }
    let pending = createList<ExpressionRef>();
    appendRow(pending, root);
    while (rowCount(pending) !== 0) {
        const at = popRow(pending);
        if (known.at(at.position) === 1) {
            continue;
        }
        if (
            known.at(at.position) === 2 ||
            (at.position !== root.position && useOf(view, view.points.edge(at)).save !== null)
        ) {
            // The walk stops at its first save. Only ancestors on the
            // current path can have an unfinished negative answer.
            let current: Occurrence = at;
            while (is<ExpressionRef>(current)) {
                known.replace(current.position, 2);
                if (current.position === root.position) {
                    break;
                }
                current = view.points.parent(current);
            }
            return true;
        }
        known.replace(at.position, 1);
        const row = rowAt(tree.expressions, at.position);
        if (is<Read | Literal>(row.kind)) {
            continue;
        }
        const inputs = expressionInputs(row);
        for (let i: uint32 = 0; i < rowCount(inputs); i += 1) {
            appendRow(pending, rowAt(inputs, i).expression);
        }
    }
    return false;
}

// How the called function takes an input. The position counts the receiver of the call, if it has one. The contract of
// a machine operation is only the type of its result.
export function formalMode(
    program: Program,
    call: Invocation,
    position: uint32,
    received: boolean,
): PassingMode | null {
    const signature = call.signature;
    if (is<CallSignature>(signature)) {
        const first: uint32 = received && !signature.receiver ? 1 : 0;
        return position < first ? null : program.input(program.at(signature.inputs, position - first)).content;
    }
    const target: borrow<PublishedTarget> = call.target;
    if (is<Declared>(target) && is<InstanceKey>(target.key) && target.key.made()) {
        return readPassing;
    }
    if (is<Declared>(target) && received) {
        if (position === 0) {
            const key = target.key;
            const method = is<RequirementKey>(key) ? key.member : is<OverloadKey>(key) ? key.member : key.declaration();
            return program.rows.declaredSignature(method).receiver;
        }
        return program.types.parameterAccess(signature, position - 1);
    }
    return is<MachineTarget>(target) ? null : program.types.parameterAccess(signature, position);
}

// Work backwards only to decide which earlier evaluations precede a
// saved observation. Hand the original order to every target.
export function strictOperands(
    view: Observations,
    known: mut<Uint32Vector>,
    children: List<Child>,
    call: Invocation | null,
    offset: uint32,
): List<Use> | null {
    let pending = createList<Use>();
    let saved = false;
    for (let i = rowCount(children); i !== 0; i -= 1) {
        const item = orderedUse(
            view,
            rowAt(children, i - 1),
            saved,
            call === null ? null : formalMode(view.program, call, i - 1 + offset, offset !== 0),
        );
        if (item === null) {
            return null;
        }
        saved = saved || (i > 1 && savesWithin(view, known, item));
        appendRow(pending, move(item));
    }
    let result = createList<Use>();
    while (rowCount(pending) !== 0) {
        appendRow(result, popRow(pending));
    }
    return move(result);
}

// `later` says that a later operand is saved. `waits` says that this one then has to be finished before it.
function operand(view: Observations, child: Child, later: boolean, waits: boolean, formal: PassingMode | null): Use {
    const ref = child.expression;
    const keys = view.points.takes(ref);
    const place = view.points.place(ref);
    const cut = separated(view.code, view.points, ref);
    const action = view.action(ref);
    let support = createList<Support>();
    let last = keys.count() !== 0;
    let mode = child.mode;
    for (let i: uint32 = 0; i < keys.count(); i += 1) {
        const key = keys.at(i);
        const use = view.code.use(key);
        if (use.action.same(useTake)) {
            mode = use.access;
        }
        const final = view.homes.lastSupport(view.code, view.points, key);
        last = last && final;
        for (let j: uint32 = 0; j < use.support.count; j += 1) {
            appendRow(support, translated(view, view.code.support(view.code.at(use.support, j)), final));
        }
    }
    const taken = keys.count() === 1 ? view.code.use(keys.at(0)) : null;
    const backing = taken === null ? null : wholeBacking(view.code, taken);
    const activation: Activation | null = !is<Lend>(action)
        ? null
        : taken === null
          ? new Immediate()
          : activationOf(view, child, taken);
    const home = savedIn(view, child, !later && cut === null && (activation === null || is<Immediate>(activation)));
    const slot = is<Id<Slot>>(home) ? home : waits ? beforeSavedOperand(view.code, view.points, ref) : null;
    if (is<SelectOnly>(action) && slot !== null && rowCount(support) === 0) {
        support = baseSupport(view, ref, slot);
        last = last && rowCount(support) === 0;
    }
    if (is<Lend>(action) && mode.owned()) {
        mode = readPassing;
    }
    mode = formal ?? mode;
    if (is<MoveValue>(action) && place !== null && mode.owned() && rowCount(support) === 0) {
        last = true;
    }
    const dropped = discarded(view, ref);
    const unclaimed = dropped && home === null ? producedHome(view, ref, true) : null;
    const test = child.decision;
    const times = new UsePoints(
        view.point(observation(view, ref, slot, dropped)),
        slot !== null ? view.binding(slot) : is<StableInput>(home) ? home : null,
        view.point(child.take),
        test === null ? null : view.point(test),
        child.convert === null ? null : view.point(child.convert),
    );
    const locations = new Backing(
        view.selectors(place),
        move(support),
        cut === null ? null : new Separation(view.point(cut.point), cut.index),
        backing === null ? null : view.location(backing),
        unclaimed === null ? null : view.binding(unclaimed),
    );
    const input = new Operand(view.local(ref), action, mode, last, dropped);
    return new Use(input, times, move(locations), move(activation), literalEscapes(view, ref, action));
}

export function useOf(view: Observations, child: Child): Use {
    return operand(view, child, false, false, null);
}

// Null when an effect has to finish before a later save and no home can hold its result. The called function says how
// it takes the value. That also holds for a constant, which no verified use describes.
export function orderedUse(view: Observations, child: Child, later: boolean, formal: PassingMode | null): Use | null {
    const waits =
        later &&
        is<CopyValue | MoveValue>(view.action(child.expression)) &&
        observationEffect(view.code, view.points, child.expression);
    const result = operand(view, child, later, waits, formal);
    if (waits && result.save === null) {
        return null;
    }
    return move(result);
}
