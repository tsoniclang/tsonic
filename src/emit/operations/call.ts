import { loan, lend, carried } from "../../layout/loan.js";
import { textCall } from "../values/text.js";
import { mapCall } from "./map.js";
import { listCall } from "./list.js";
import { storage } from "../../layout/shape.js";
import { Id } from "@base/identity/id";
import type { BodyRows } from "@core/bodies/body";
import { unknownCall } from "../values/unknown.js";
import { builtUnknown, builtError, builtErrorText } from "@types/builtins/operations";
import type { Routine } from "../../tree/routine.js";
import { patternCall } from "../values/pattern.js";
import { createError, resourceCall } from "../values/shared.js";
import { valueCall } from "./closure.js";
import type { Slot } from "@core/storage/slot";
import type { CallSignature } from "@core/storage/signature";
import type { Alternatives } from "../../layout/view.js";
import { SlotTarget, ValueTarget, BuiltInTarget, type Call } from "@core/operations/call";
import type { InstanceKey, ExternalKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { mode } from "../slots/variable.js";
import { Reference, Invoke, TextCall } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { argumentValue, whole } from "../slots/operand.js";

export function call(program: Program, rows: BodyRows, operation: Call, routine: Routine, choices: Alternatives): Assign | null {
    const target = operation.target;
    if (is<ValueTarget>(target)) return valueCall(program, rows, operation, target);
    if (is<BuiltInTarget>(target)) {
        if (target.operation.family.same(builtUnknown.family)) return unknownCall(program, rows, operation, target, routine);
        if (target.operation.replaces()) return exchange(program, rows, operation, routine);
        if (target.operation.same(builtError)) return createError(program, rows, operation, false);
        if (target.operation.same(builtErrorText)) return createError(program, rows, operation, true);
        const resource = resourceCall(program, rows, operation, target.operation, routine);
        if (resource !== null) return move(resource);
        const pattern = patternCall(program, rows, operation, target.operation);
        if (pattern !== null) return move(pattern);
        const text = textCall(program, rows, operation, target);
        if (text !== null) return move(text);
        const list = listCall(program, rows, operation, target.operation);
        if (list !== null) return move(list);
        return mapCall(program, rows, operation, target);
    }
    if (is<SlotTarget>(target)) {
        const receiver = rows.taken.at(rows.pool.at(operation.inputs, 0));
        if (!is<Id<Slot>>(receiver)) return null;
        const type = rows.slots.at(receiver).type.position;
        const signature = choices.requirement(program, type, target.position);
        if (signature === null) return null;
        let invoke = new Invoke(type);
        invoke.direct = false;
        invoke.slot = target.position;
        let object = new Reference(receiver.position);
        object.take = program.rows.inputs.at(program.rows.pool.at(signature.inputs, 0)).content.owned();
        invoke.callee = move(object);
        return invokeCall(program, rows, operation, signature, move(invoke));
    }
    if (is<Id<ExternalKey>>(target)) {
        let adapter = new Invoke(target.position);
        adapter.native = true;
        return invokeCall(program, rows, operation, program.rows.externals.at(target).signature, move(adapter));
    }
    if (!is<Id<InstanceKey>>(target)) return null;
    const signature = program.rows.instances.at(target).signature;
    return invokeCall(program, rows, operation, signature, new Invoke(target.position));
}

function invokeCall(program: Program, rows: BodyRows, operation: Call, signature: CallSignature, invoke: owned<Invoke>): Assign | null {
    invoke.address = !signature.content.owned() && !loan(program, signature.result, signature.content.read()) && !carried(program, signature.result, signature.content.read());
    for (let i: uint32 = invoke.slot === null ? 0 : 1; i < operation.inputs.count; i += 1) {
        const argument = rows.taken.at(rows.pool.at(operation.inputs, i));
        const input = program.rows.inputs.at(program.rows.pool.at(signature.inputs, i));
        let value = argumentValue(program, argument, input.content.read());
        if (value === null) return null;
        if (is<Reference>(value) && input.content.owned() && storage(program, input.type)) value.take = true;
        const descriptor = loan(program, input.type, input.content.read());
        if (descriptor) {
            if (!is<Reference>(value)) return null;
            value.lend = lend(rows, value);
        }
        invoke.modes.add(!descriptor && is<Reference>(value) && !carried(program, input.type, input.content.read()) ? mode(input.content) : "");
        invoke.arguments.add(move(value));
    }
    const result = operation.result;
    const bind = invoke.address;
    let assign = new Assign(result === null ? null : result.position, move(invoke));
    assign.bind = bind;
    assign.install = signature.content.owned() && storage(program, signature.result);
    return move(assign);
}

function exchange(program: Program, rows: BodyRows, call: Call, routine: Routine): Assign | null {
    const result = call.result;
    if (result === null || call.inputs.count !== 2) return null;
    const destination = whole(program, rows.taken.at(rows.pool.at(call.inputs, 0)));
    let next = whole(program, rows.taken.at(rows.pool.at(call.inputs, 1)));
    if (!is<Reference>(destination) || next === null) return null;
    const managed = routine.slots[result.position].type.storage();
    if (managed && is<Reference>(next)) next.take = true;
    let value = new TextCall("Exchange");
    value.owner = "Place";
    value.byRef = true;
    value.arguments.add(move(destination));
    value.arguments.add(move(next));
    let assign = new Assign(result.position, move(value));
    assign.install = managed;
    return move(assign);
}
