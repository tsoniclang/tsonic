import { rolePointer } from "../../source/facts.js";
import { readPassing, type TypeId } from "../../types/rows/type-rows.js";
import { ordinaryForm } from "../../core/bodies/function.js";
import {
    Atomic,
    Init,
    Store,
    validWord,
    listLen,
    ListAction,
    MachineTarget,
    slicePartToChange,
    listPop,
    listRemove,
    Resize,
    SliceAction,
    listSwap,
} from "../../core/operations/machine.js";
import { type Call } from "../../core/operations/call.js";
import { hasElements, kindList, kindNever, kindSlice, kindString, kindUInt32 } from "../../types/domains/domains.js";
import type { Body } from "../../core/bodies/body.js";
import { type Slot } from "../../core/storage/slot.js";
import { Id } from "../../base/identity/id.js";
import { storedType } from "../../core/storage/constant.js";
import { is, type uint32 } from "../../platform/core.js";
import type { Program } from "../rows/program.js";

function validResize(program: Program, body: Body, op: Call, action: Resize, element: TypeId): boolean {
    if (op.result !== null || !program.copies(element)) {
        return false;
    }
    const fill = body.taken(body.at(op.inputs, 2));
    if (is<Id<Slot>>(fill)) {
        const slot = body.slot(fill);
        if (!slot.type.same(element) || !slot.content.same(readPassing)) {
            return false;
        }
    } else {
        const type = storedType(program.value(fill));
        if (type === null ? !program.types.kind(element).same(kindString) : !type.same(element)) {
            return false;
        }
    }
    const clone = action.clone;
    if (clone === null) {
        return program.implicit(element);
    }
    if (program.implicit(element) || clone.position >= program.instances()) {
        return false;
    }
    const instance = program.instance(clone);
    const signature = instance.signature;
    if (!instance.form.same(ordinaryForm) || signature.inputs.count !== 1) {
        return false;
    }
    const input = program.input(program.at(signature.inputs, 0));
    return (
        input.type.same(element) &&
        input.content.same(readPassing) &&
        signature.result.same(element) &&
        signature.content.owned()
    );
}

export function validCollection(program: Program, body: Body, op: Call, target: MachineTarget): boolean {
    const action = target.operation;
    const type = target.type;
    const kind = program.types.kind(type);
    if (!hasElements(kind)) {
        return false;
    }
    const input = body.taken(body.at(op.inputs, 0));
    if (!is<Id<Slot>>(input) || !body.slot(input).type.same(type)) {
        return false;
    }
    const receiver = body.slot(input).content;
    const result = op.result;
    const element = program.types.argument(type, 0);
    if (is<SliceAction>(action)) {
        if (result === null) {
            return false;
        }
        const slot = body.slot(result);
        if (!program.types.kind(slot.type).same(kindSlice) || !program.types.argument(slot.type, 0).same(element)) {
            return false;
        }
        const edit = slicePartToChange.same(action.action);
        return !slot.content.owned() && slot.content.mutable() === edit && (!edit || receiver.mutable());
    }
    if (!is<ListAction>(action)) {
        return false;
    }
    const step = action.action;
    if (listLen.same(step)) {
        return result !== null && program.types.kind(body.slot(result).type).same(kindUInt32);
    }
    if (!receiver.mutable()) {
        return false;
    }
    if (listSwap.same(step)) {
        return result === null;
    }
    if (!kind.same(kindList)) {
        return false;
    }
    if (is<Resize>(step)) {
        return validResize(program, body, op, step, element);
    }
    if (listPop.same(step)) {
        return result !== null;
    }
    if (listRemove.same(step)) {
        // The bounds check still runs for never[]. There is no value on its normal edge.
        if (program.types.kind(element).same(kindNever)) {
            return result === null;
        }
        return result !== null && body.slot(result).content.owned() && body.slot(result).type.same(element);
    }
    return result === null;
}

// Order domain and arity are checked in validMachineShape before inspecting the operands.
export function validAtomicCall(
    program: Program,
    body: Body,
    op: Call,
    target: MachineTarget,
    atomic: Atomic,
): boolean {
    const word = target.type;
    if (program.types.argumentCount(word) !== 1) {
        return false;
    }
    const element = program.types.argument(word, 0);
    const form = program.classForm(element);
    if (!validWord(atomic, program.types.kind(element), form !== null && rolePointer.same(form.runtime))) {
        return false;
    }
    const init = is<Init>(atomic.action);
    for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
        const value = body.taken(body.at(op.inputs, i));
        if (i === 0 && !init) {
            if (!is<Id<Slot>>(value) || !body.slot(value).content.read() || !body.slot(value).type.same(word)) {
                return false;
            }
        } else if (is<Id<Slot>>(value)) {
            if (!body.slot(value).content.owned() || !body.slot(value).type.same(element)) {
                return false;
            }
        } else {
            const actual = storedType(program.value(value));
            if (actual === null || !actual.same(element)) {
                return false;
            }
        }
    }
    const result = op.result;
    if (is<Store>(atomic.action)) {
        return result === null;
    }
    return result !== null && body.slot(result).content.owned() && body.slot(result).type.same(init ? word : element);
}
