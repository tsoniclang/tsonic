import { DirectField } from "../../tree/choices.js";
import type { Id } from "@base/identity/id";
import {
    type ArmValue,
    Call,
    Cast,
    Compare,
    type ExpressionKind,
    Element as SharedElement,
    type Field as Member,
    Literal,
    Projection,
    Read,
    Scalar,
    type SharedField,
    type ThroughLoan,
} from "@core/bodies/expressions";
import { BindingRef, type ExpressionRef } from "@core/bodies/structure";
import type { ModuleConstantId } from "@core/storage/key";
import { type borrow, is, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Invocation } from "@program/targets/control/bodies";
import {
    type Activation,
    Deferred,
    Deref,
    FieldPath,
    Lend,
    type Location,
    SavedIndex,
    Simultaneous,
    type Suspension,
    type Use,
} from "@program/targets/control/events";
import type { Binding } from "../../tree/binding.js";
import { Address, Global, Field, Load, Variable } from "../../tree/expression.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

// Only plain Rust places can be observed at the call without running work.
export function directBase(frame: Frame, value: ExpressionId, changing: boolean): Id<Binding> | Global | null {
    const row = frame.tree.expressionAt(value);
    if (is<Address>(row)) {
        return directBase(frame, row.place, changing);
    }
    if (is<Load>(row) && (row.safe || frame.tree.isReference(row.pointer))) {
        return directBase(frame, row.pointer, changing);
    }
    if (is<Field>(row) && is<DirectField>(row.storage)) {
        return directBase(frame, row.object, changing);
    }
    if (is<Global>(row) && !row.lazy && !changing) {
        return row;
    }
    if (!is<Variable>(row) || row.take || (!changing && row.write) || frame.tree.mixed(row.name)) {
        return null;
    }
    const slot = frame.tree.bindings.at(row.name);
    return slot.manual || slot.capture !== null || slot.redirected || slot.parts !== null ? null : row.name;
}

// A changing loan of an element at a constant position. Selecting it has no effect, so the call itself can form it
// together with the loan of another element.
export function constantElement(page: Source, use: Use): boolean {
    const place: borrow<Location | null> = page.body.place(use);
    if (place === null || !is<Lend>(use.access) || !use.mode.mutable()) {
        return false;
    }
    let element = false;
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        const part = rowAt(place.path, i);
        if (is<SavedIndex>(part)) {
            if (is<BindingRef>(part.index)) {
                return false;
            }
            element = true;
        }
    }
    return element;
}

// Loans of one call that shared grants together have the same number.
export function jointGrant(page: Source, use: Use): uint32 | null {
    const activation: borrow<Activation | null> = use.activation;
    if (is<Simultaneous>(activation)) {
        return rowAt(activation.children, 0).position;
    }
    if (!constantElement(page, use)) {
        return null;
    }
    return is<Deferred>(activation) ? activation.child.position : use.expression.position;
}

// Whether the work of an input leaves alone what every earlier input of the call lends.
export function apart(page: Source, call: Call<Use, Invocation>, count: uint32, use: Use): boolean {
    const receiver: borrow<Use | null> = call.receiver;
    const offset: uint32 = receiver === null ? 0 : 1;
    for (let i: uint32 = 0; i < count; i += 1) {
        const prior: borrow<Use> = receiver !== null && i === 0 ? receiver : rowAt(call.inputs, i - offset);
        if (is<Lend>(prior.access) && !independentWork(page, prior, use.expression)) {
            return false;
        }
    }
    return true;
}

// Compare the places and the backings of all operands below the expression with those of the loan.
function independentWork(page: Source, loan: Use, id: ExpressionRef): boolean {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(id).kind;
    if (is<Literal>(kind) || (is<Read>(kind) && !is<BindingRef>(kind.root))) {
        return true;
    }
    if (is<Projection<Use>>(kind)) {
        const part: borrow<Member | SharedField | ArmValue | SharedElement<Use> | ThroughLoan> = kind.part;
        return (
            independentUse(page, loan, kind.base) &&
            (!is<SharedElement<Use>>(part) || independentUse(page, loan, part.selector))
        );
    }
    if (is<Scalar<Use>>(kind)) {
        const right: borrow<Use | null> = kind.right;
        return independentUse(page, loan, kind.left) && (right === null || independentUse(page, loan, right));
    }
    if (is<Compare<Use>>(kind)) {
        return independentUse(page, loan, kind.left) && independentUse(page, loan, kind.right);
    }
    if (is<Cast<Use>>(kind)) {
        return independentUse(page, loan, kind.value);
    }
    if (!is<Call<Use, Invocation>>(kind) || kind.callee !== null) {
        return false;
    }
    const receiver: borrow<Use | null> = kind.receiver;
    if (receiver !== null && !independentUse(page, loan, receiver)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(kind.inputs); i += 1) {
        if (!independentUse(page, loan, rowAt(kind.inputs, i))) {
            return false;
        }
    }
    return true;
}

function independentUse(page: Source, loan: Use, use: Use): boolean {
    const place: borrow<Location | null> = page.body.place(use);
    const own = place !== null && !computed(page, use);
    // Two loans for reading can stand beside each other.
    if (loan.mode.mutable() || use.mode.mutable()) {
        if (place !== null && own && (reaches(page, loan, place) || lentLocal(page, place))) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(use.support); i += 1) {
            const backing: borrow<Location> = rowAt(use.support, i).backing;
            // The place itself is the exact part of its own root.
            if (!(place !== null && own && sameRoot(place, backing)) && reaches(page, loan, backing)) {
                return false;
            }
        }
    }
    return own || independentWork(page, loan, use.expression);
}

// Whether the value comes out of work of this operand: it has no place, or its place lies in a result saved on the way.
export function computed(page: Source, use: Use): boolean {
    const place: borrow<Location | null> = page.body.place(use);
    if (place === null) {
        return true;
    }
    const root: borrow<BindingRef | ModuleConstantId> = place.root;
    return is<BindingRef>(root) && page.body.binding(root).temporary;
}

// A local that holds a loan can have taken it out of the very place that the call changes.
// The inputs of a body are apart from each other.
function lentLocal(page: Source, place: Location): boolean {
    const root: borrow<BindingRef | ModuleConstantId> = place.root;
    if (!is<BindingRef>(root) || page.isInput(root)) {
        return false;
    }
    const row = page.body.binding(root);
    return !row.mode.owned() || page.layout.carriesLoan(row.type);
}

function reaches(page: Source, loan: Use, place: Location): boolean {
    const own: borrow<Location | null> = page.body.place(loan);
    if (own !== null && overlaps(own, place)) {
        return true;
    }
    for (let i: uint32 = 0; i < rowCount(loan.support); i += 1) {
        const backing: borrow<Location> = rowAt(loan.support, i).backing;
        if (!(own !== null && sameRoot(own, backing)) && overlaps(backing, place)) {
            return true;
        }
    }
    return false;
}

function sameRoot(a: Location, b: Location): boolean {
    const left: borrow<BindingRef | ModuleConstantId> = a.root;
    const right: borrow<BindingRef | ModuleConstantId> = b.root;
    return is<BindingRef>(left) && is<BindingRef>(right) && left.position === right.position;
}

// Two places of one owner are apart from the first field in which they differ.
function overlaps(a: Location, b: Location): boolean {
    if (!sameRoot(a, b)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.path) && i < rowCount(b.path); i += 1) {
        const x = rowAt(a.path, i);
        const y = rowAt(b.path, i);
        if (is<Deref>(x) && is<Deref>(y)) {
            continue;
        }
        if (!is<FieldPath>(x) || !is<FieldPath>(y)) {
            return true;
        }
        if (x.index !== y.index) {
            return false;
        }
    }
    return true;
}
