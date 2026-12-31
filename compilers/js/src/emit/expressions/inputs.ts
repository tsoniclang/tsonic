import { Id } from "@base/identity/id";
import {
    type Call,
    Compare,
    type ExpressionKind,
    Field,
    Literal,
    Negate,
    Projection,
    Read,
    Scalar,
    ThroughLoan,
} from "@core/bodies/expressions";
import { BindingRef, type ExpressionRef } from "@core/bodies/structure";
import type { InstanceKey } from "@core/storage/key";
import { CallSignature } from "@core/storage/signature";
import { MachineTarget } from "@core/operations/machine";
import type { Types } from "@types/formation/formation";
import type { TypeId } from "@types/rows/type-rows";
import { type borrow, is, type uint32 } from "@platform/core";
import { appendRow, createList, popRow, rowAt, rowCount } from "@platform/list";
import { ConstructorBody, Host, type Invocation, Ordinary, type Target } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/control/select";
import {
    CopyValue,
    Deref,
    FieldPath,
    Lend,
    type Location,
    MoveValue,
    type Suspension,
    type Use,
} from "@program/targets/control/events";
import { readOnlyArgument } from "../../layout/loans/forms.js";
import type { Source } from "../frame/source.js";

// The receiver, if there is one, has position zero.
export function inputAt(node: Call<Use, Invocation>, index: uint32): borrow<Use, node> {
    const receiver: borrow<Use | null> = node.receiver;
    if (receiver === null) {
        return rowAt(node.inputs, index);
    }
    return index === 0 ? receiver : rowAt(node.inputs, index - 1);
}

function count(node: Call<Use, Invocation>): uint32 {
    const receiver: borrow<Use | null> = node.receiver;
    const inputs = rowCount(node.inputs);
    return receiver === null ? inputs : inputs + 1;
}

// A place of this body that only its own names and loans reach.
function privateRoot(source: Source, use: Use): BindingRef | null {
    const place: borrow<Location | null> = use.place;
    if (place === null) {
        return null;
    }
    const root = place.root;
    if (!is<BindingRef>(root)) {
        return null;
    }
    const home = source.body.binding(root);
    if (home.storage.captured || home.storage.addressRequired || home.storage.sharedCell) {
        return null;
    }
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        if (!is<FieldPath | Deref>(rowAt(place.path, i))) {
            return null;
        }
    }
    return root;
}

function throughLoan(use: Use): boolean {
    const place: borrow<Location | null> = use.place;
    if (place === null) {
        return true;
    }
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        if (is<Deref>(rowAt(place.path, i))) {
            return true;
        }
    }
    return false;
}

// Such an operand reads and computes. It changes nothing.
function calm(source: Source, id: ExpressionRef): boolean {
    let open = createList<ExpressionRef>();
    appendRow(open, id);
    while (rowCount(open) !== 0) {
        const at = popRow(open);
        const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(at).kind;
        if (is<Literal | Read>(kind)) {
            continue;
        }
        if (is<Projection<Use>>(kind)) {
            if (!is<Field | ThroughLoan>(kind.part)) {
                return false;
            }
            appendRow(open, kind.base.expression);
        } else if (is<Negate<Use>>(kind)) {
            appendRow(open, kind.value.expression);
        } else if (is<Compare<Use>>(kind)) {
            appendRow(open, kind.left.expression);
            appendRow(open, kind.right.expression);
        } else if (is<Scalar<Use>>(kind)) {
            appendRow(open, kind.left.expression);
            const right: borrow<Use | null> = kind.right;
            if (right !== null) {
                appendRow(open, right.expression);
            }
        } else {
            return false;
        }
    }
    return true;
}

// Whether another input can change the place while the call reads it.
function changes(source: Source, other: Use, root: BindingRef, loaned: boolean): boolean {
    const lent = is<Lend>(other.access) && other.mode.mutable();
    if (!lent && !is<MoveValue>(other.access)) {
        return false;
    }
    if (loaned) {
        return lent || other.place !== null;
    }
    const place: borrow<Location | null> = other.place;
    if (place === null) {
        return false;
    }
    const from = place.root;
    return is<BindingRef>(from) && from.position === root.position;
}

// Whether nothing reaches a lent value after the call, because the result holds no loan.
// An operation of the machine names only the type of its result.
export function passing(source: Source, node: Call<Use, Invocation>, index: uint32): boolean {
    const use = inputAt(node, index);
    const target: borrow<Target> = node.target.target;
    if (!is<Lend>(use.access) || is<MachineTarget>(target)) {
        return false;
    }
    const signature: borrow<CallSignature | TypeId> = node.target.signature;
    const types: borrow<Types> = source.program.types;
    const mode = is<CallSignature>(signature) ? signature.content.local() : types.resultBinding(signature).access;
    const result = is<CallSignature>(signature) ? signature.result : types.resultType(signature);
    return mode.value() && !source.layout.selection.facts.contents.containsLoan(result);
}

// Whether the call can read the original instead of a copy.
export function original(source: Source, node: Call<Use, Invocation>, index: uint32): boolean {
    const target: borrow<Target> = node.target.target;
    const use = inputAt(node, index);
    if (!is<CopyValue>(use.access) || !is<Id<InstanceKey>>(target) || !is<Host>(node.target.domain)) {
        return false;
    }
    const type = source.body.expression(use.expression).type;
    if (node.callee !== null || source.layout.releasing.has(type)) {
        return false;
    }
    const selection: borrow<Selection> = source.layout.selection;
    if (!readOnlyArgument(selection, target, index)) {
        return false;
    }
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(use.expression).kind;
    if (is<Read>(kind) && !is<BindingRef>(kind.root)) {
        return !selection.constantLoanEscapes(kind.root);
    }
    // A body that pauses reads its input after the call returned.
    const form = selection.body(selection.facts.bodies.instance(target), new Host()).form;
    const root = privateRoot(source, use);
    if (root === null || !is<Ordinary | ConstructorBody>(form)) {
        return false;
    }
    const loaned = throughLoan(use);
    for (let i: uint32 = 0; i < count(node); i += 1) {
        if (i === index) {
            continue;
        }
        const other = inputAt(node, i);
        // A callee that only reads the last use of the same place changes nothing for this input.
        const reads = is<MoveValue>(other.access) && readOnlyArgument(selection, target, i);
        if ((!reads && changes(source, other, root, loaned)) || (i > index && !calm(source, other.expression))) {
            return false;
        }
    }
    return true;
}
