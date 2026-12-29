import { MachineTarget, ListAction, SliceAction } from "@core/operations/machine";
import type { Shapes } from "../../layout/size.js";
import { loan, lend, carried } from "../../layout/loan.js";
import { listCall } from "./list.js";
import { machineMethod } from "../../selection/machine.js";
import { rolePointer } from "@source/facts";
import { kindBoolean } from "@types/domains/domains";
import { carrierValue, storage } from "../../layout/shape.js";
import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import type { Routine } from "../../tree/routine.js";
import { valueCall } from "./closure.js";
import { type Constant, ScalarConstant } from "@core/storage/constant";
import type { Slot } from "@core/storage/slot";
import type { CallSignature } from "@core/storage/signature";
import type { Plan } from "../slots/plan.js";
import { SlotTarget, ValueTarget, type Target, type Call } from "@core/operations/call";
import type { InstanceKey, ExternalKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { mode } from "../slots/variable.js";
import { Member, Reference, Invoke, MachineUnit } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { argumentValue, whole } from "../slots/operand.js";

export function call(plan: Plan, operation: Call, target: Target, routine: mut<Routine>): Assign | null {
    const shapes: borrow<Shapes> = plan.shapes;
    const rows: borrow<Body> = plan.code.body;
    const program: borrow<Program> = shapes.program;
    if (is<MachineTarget>(target)) {
        const op = target.operation;
        if (is<ListAction | SliceAction>(op)) {
            return listCall(shapes, rows, operation, op);
        }
        return instruction(plan, operation, target, routine);
    }
    if (is<ValueTarget>(target)) {
        return valueCall(plan, operation, target, routine);
    }
    if (is<SlotTarget>(target)) {
        const receiver = rows.taken(rows.at(operation.inputs, 0));
        if (!is<Id<Slot>>(receiver)) {
            return null;
        }
        const type = rows.slot(receiver).type.position;
        const signature = plan.choices.requirement(program, type, target.position);
        if (signature === null) {
            return null;
        }
        let invoke = new Invoke(type);
        invoke.direct = false;
        invoke.slot = target.position;
        let object = new Reference(receiver.position);
        object.take = program.input(program.at(signature.inputs, 0)).content.owned();
        invoke.callee = move(object);
        return invokeCall(plan, routine, operation, signature, move(invoke));
    }
    if (is<Id<ExternalKey>>(target)) {
        let adapter = new Invoke(target.position);
        adapter.native = true;
        return invokeCall(plan, routine, operation, program.external(target).signature, move(adapter));
    }
    if (!is<Id<InstanceKey>>(target)) {
        return null;
    }
    const signature = program.instance(target).signature;
    return invokeCall(plan, routine, operation, signature, new Invoke(target.position));
}

function instruction(plan: Plan, operation: Call, target: MachineTarget, routine: mut<Routine>): Assign | null {
    const shapes: borrow<Shapes> = plan.shapes;
    const rows: borrow<Body> = plan.code.body;
    const method = machineMethod(target.operation);
    const program: borrow<Program> = shapes.program;
    const carrier = program.types.carrier(target.type);
    const owner = carrier === null ? null : carrierValue(shapes, carrier);
    if (carrier !== null && owner === null) {
        return null;
    }
    if (method.owner === "Interior" && method.name === "Value") {
        const result = operation.result;
        let cell = whole(shapes, rows.taken(rows.at(operation.inputs, 0)));
        if (result === null || !is<Reference>(cell)) {
            return null;
        }
        cell.fields.push(new Member("cell", null));
        const slot = rows.slot(result);
        if (loan(program, slot.type, slot.content.read())) {
            cell.lend = true;
            return new Assign(result.position, move(cell));
        }
        let access = new Assign(result.position, move(cell));
        access.bind = !carried(program, slot.type, slot.content.read());
        return move(access);
    }
    let code = new MachineUnit(
        method,
        owner === null ? "" : owner.keyword,
        owner === null ? "" : owner.viewItem,
        plan.test,
    );
    if (carrier !== null) {
        const element = carrier.element;
        if (method.owner === "Word") {
            const layout = program.classLayout(element);
            code.booleanWord = program.types.kind(element).same(kindBoolean);
            code.pointerWord = layout !== null && rolePointer.same(layout.form.runtime);
        }
        if (method.name === "End" && (shapes.selected.hasDuty(element) || storage(shapes, element))) {
            code.release = element.position;
            routine.endPolicies.push(element.position);
        }
    }
    for (let i: uint32 = 0; i < operation.inputs.count; i += 1) {
        let value = whole(shapes, rows.taken(rows.at(operation.inputs, i)));
        if (value === null) {
            return null;
        }
        const consumes =
            (method.name === "Put" && i === 2) || (method.owner === "Interior" && method.name === "Create" && i === 0);
        if (consumes && carrier !== null && is<Reference>(value) && storage(shapes, carrier.element)) {
            value.take = true;
        }
        if (method.owner === "Place" && i === 1 && is<Reference>(value) && storage(shapes, target.type)) {
            value.take = true;
        }
        code.arguments.push(move(value));
    }
    const result = operation.result;
    let assign = new Assign(result === null ? null : result.position, move(code));
    if (result !== null) {
        const slot = rows.slot(result);
        assign.bind = !slot.content.owned() && !carried(program, slot.type, slot.content.read());
        assign.install = slot.content.owned() && storage(shapes, slot.type);
    }
    return move(assign);
}

function invokeCall(
    plan: Plan,
    routine: Routine,
    operation: Call,
    signature: CallSignature,
    invoke: owned<Invoke>,
): Assign | null {
    const shapes: borrow<Shapes> = plan.shapes;
    const rows: borrow<Body> = plan.code.body;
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
        invoke.modes.push(
            !descriptor && is<Reference>(value) && !carried(program, input.type, input.content.read())
                ? mode(input.content, !value.constant && routine.slots[value.slot].type.interior)
                : "",
        );
        invoke.arguments.push(move(value));
    }
    const result = operation.result;
    const bind = invoke.address;
    let assign = new Assign(result === null ? null : result.position, move(invoke));
    assign.bind = bind;
    assign.install = signature.content.owned() && storage(shapes, signature.result);
    return move(assign);
}
