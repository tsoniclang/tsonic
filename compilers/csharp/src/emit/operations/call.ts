import {
    MachineTarget,
    ErrorAction,
    ListAction,
    SliceAction,
    ReplaceValue,
    ScalarUnit,
    validMachineShape,
} from "@core/operations/machine";
import type { Shapes } from "../../layout/size.js";
import { loan, lend, carried } from "../../layout/loan.js";
import { listCall } from "./list.js";
import { storage } from "../../layout/shape.js";
import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import { builtErrorText } from "@types/builtins/operations";
import type { Routine } from "../../tree/routine.js";
import { valueCall } from "./closure.js";
import { type Constant, ScalarConstant } from "@core/storage/constant";
import type { Slot } from "@core/storage/slot";
import type { CallSignature } from "@core/storage/signature";
import type { Alternatives } from "../../layout/view.js";
import { SlotTarget, ValueTarget, BuiltInTarget, type Call } from "@core/operations/call";
import type { InstanceKey, ExternalKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { mode } from "../slots/variable.js";
import { Reference, Invoke, MachineUnit, TextCall } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { argumentValue, whole } from "../slots/operand.js";

export function call(
    shapes: Shapes,
    rows: Body,
    operation: Call,
    routine: Routine,
    choices: Alternatives,
): Assign | null {
    const program: borrow<Program> = shapes.program;
    const target = operation.target;
    if (is<MachineTarget>(target)) {
        if (!validMachineShape(target, program.types.carrier(target.type), operation.inputs.count)) {
            return null;
        }
        const op = target.operation;
        if (is<ListAction | SliceAction>(op)) {
            return listCall(shapes, rows, operation, op);
        }
        if (is<ReplaceValue>(op)) {
            return exchange(shapes, rows, operation, routine);
        }
        const result = operation.result;
        if (result === null || !is<ScalarUnit | ErrorAction>(op)) {
            return null;
        }
        const input = whole(shapes, rows.taken(rows.at(operation.inputs, 0)));
        return input === null ? null : new Assign(result.position, new MachineUnit(target, move(input)));
    }
    if (is<ValueTarget>(target)) {
        return valueCall(shapes, rows, operation, target, choices);
    }
    if (is<BuiltInTarget>(target)) {
        return target.operation.same(builtErrorText) ? readError(shapes, rows, operation) : null;
    }
    if (is<SlotTarget>(target)) {
        const receiver = rows.taken(rows.at(operation.inputs, 0));
        if (!is<Id<Slot>>(receiver)) {
            return null;
        }
        const type = rows.slot(receiver).type.position;
        const signature = choices.requirement(program, type, target.position);
        if (signature === null) {
            return null;
        }
        let invoke = new Invoke(type);
        invoke.direct = false;
        invoke.slot = target.position;
        let object = new Reference(receiver.position);
        object.take = program.input(program.at(signature.inputs, 0)).content.owned();
        invoke.callee = move(object);
        return invokeCall(shapes, rows, operation, signature, move(invoke));
    }
    if (is<Id<ExternalKey>>(target)) {
        let adapter = new Invoke(target.position);
        adapter.native = true;
        return invokeCall(shapes, rows, operation, program.external(target).signature, move(adapter));
    }
    if (!is<Id<InstanceKey>>(target)) {
        return null;
    }
    const signature = program.instance(target).signature;
    return invokeCall(shapes, rows, operation, signature, new Invoke(target.position));
}

function invokeCall(
    shapes: Shapes,
    rows: Body,
    operation: Call,
    signature: CallSignature,
    invoke: owned<Invoke>,
): Assign | null {
    const program: borrow<Program> = shapes.program;
    invoke.address =
        !signature.content.owned() &&
        !loan(program, signature.result, signature.content.read()) &&
        !carried(program, signature.result, signature.content.read());
    for (let i: uint32 = invoke.slot === null ? 0 : 1; i < operation.inputs.count; i += 1) {
        const argument = rows.taken(rows.at(operation.inputs, i));
        const input = program.input(program.at(signature.inputs, i));
        const literal = is<Id<Constant>>(argument) && is<ScalarConstant>(program.value(argument));
        let value = argumentValue(shapes, argument, input.content.read() && !literal);
        if (value === null) {
            return null;
        }
        if (is<Reference>(value) && input.content.owned() && storage(shapes, input.type)) {
            value.take = true;
        }
        const descriptor = loan(program, input.type, input.content.read());
        if (descriptor) {
            if (!is<Reference>(value)) {
                return null;
            }
            value.lend = lend(rows, value);
        }
        invoke.modes.add(
            !descriptor && is<Reference>(value) && !carried(program, input.type, input.content.read())
                ? mode(input.content)
                : "",
        );
        invoke.arguments.add(move(value));
    }
    const result = operation.result;
    const bind = invoke.address;
    let assign = new Assign(result === null ? null : result.position, move(invoke));
    assign.bind = bind;
    assign.install = signature.content.owned() && storage(shapes, signature.result);
    return move(assign);
}

function exchange(shapes: Shapes, rows: Body, call: Call, routine: Routine): Assign | null {
    const result = call.result;
    if (result === null || call.inputs.count !== 2) {
        return null;
    }
    const destination = whole(shapes, rows.taken(rows.at(call.inputs, 0)));
    let next = whole(shapes, rows.taken(rows.at(call.inputs, 1)));
    if (!is<Reference>(destination) || next === null) {
        return null;
    }
    const managed = routine.slots[result.position].type.storage();
    if (managed && is<Reference>(next)) {
        next.take = true;
    }
    let value = new TextCall("Exchange");
    value.owner = "Place";
    value.byRef = true;
    value.arguments.add(move(destination));
    value.arguments.add(move(next));
    let assign = new Assign(result.position, move(value));
    assign.install = managed;
    return move(assign);
}

function readError(shapes: Shapes, rows: Body, operation: Call): Assign | null {
    const result = operation.result;
    if (result === null || operation.inputs.count !== 1) {
        return null;
    }
    let value = whole(shapes, rows.taken(rows.at(operation.inputs, 0)));
    if (!is<Reference>(value)) {
        return null;
    }
    let call = new TextCall("Read");
    call.owner = "global::Tsonic.Runtime.ErrorValue";
    call.arguments.add(move(value));
    return new Assign(result.position, move(call));
}
