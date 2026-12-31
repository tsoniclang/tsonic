import { Id } from "@base/identity/id";
import type { Call } from "@core/bodies/expressions";
import type { InstanceKey } from "@core/storage/key";
import { CallSignature } from "@core/storage/signature";
import { MachineTarget } from "@core/operations/machine";
import type { Types } from "@types/formation/formation";
import type { TypeId } from "@types/rows/type-rows";
import { type borrow, is, type uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import { Host, type Invocation, type Target } from "@program/targets/control/bodies";
import { CopyValue, Lend, type Use } from "@program/targets/control/events";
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
    return (
        node.callee === null &&
        use.sourceUnchanged &&
        !source.layout.releasing.has(type) &&
        readOnlyArgument(source.layout.selection, target, index)
    );
}
