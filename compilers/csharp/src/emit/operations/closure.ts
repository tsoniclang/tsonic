import type { Plan } from "../slots/plan.js";
import type { Routine } from "../../tree/routine.js";
import type { Shapes } from "../../layout/size.js";
import { loan, lend, carried } from "../../layout/loan.js";
import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import { type Call, type ValueTarget, externalOfTarget } from "@core/operations/call";
import { CallableConstant, type Constant } from "@core/storage/constant";
import type { Alternatives } from "../../layout/view.js";
import type { TypeId } from "@types/rows/type-rows";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { storage } from "../../layout/shape.js";
import { Invoke, Reference } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { argumentValue, whole } from "../slots/operand.js";
import { mode } from "../slots/variable.js";

// A known operation is stronger than a type-wide choice. For the
// latter, body and adapter numbers are in different identity spaces.
function invocation(choices: Alternatives, type: TypeId, target: ValueTarget): Invoke | null {
    const known = target.known;
    if (is<Id<InstanceKey>>(known)) {
        return new Invoke(choices.bodies.instance(known));
    }
    if (is<Id<ClosureKey>>(known)) {
        return new Invoke(choices.bodies.closure(known));
    }
    const external = externalOfTarget(target);
    if (external !== null) {
        return adapter(external.position);
    }
    if (known !== null) {
        return null;
    }
    const id = type.position;
    const local = choices.functions.containsKey(id);
    const native = choices.suppliers.containsKey(id);
    if (local !== native && !choices.outside.gives(type)) {
        if (local && choices.functions[id].len() === 1) {
            for (const body of choices.functions[id]) {
                return new Invoke(body);
            }
        }
        if (native && choices.suppliers[id].len() === 1) {
            for (const key of choices.suppliers[id]) {
                return adapter(key);
            }
        }
    }
    let dispatch = new Invoke(id);
    dispatch.direct = false;
    return move(dispatch);
}

function adapter(id: uint32): Invoke {
    let invoke = new Invoke(id);
    invoke.native = true;
    return move(invoke);
}

export function valueCall(plan: Plan, operation: Call, target: ValueTarget, routine: Routine): Assign | null {
    const shapes: borrow<Shapes> = plan.shapes;
    const rows: borrow<Body> = plan.code.body;
    const choices: borrow<Alternatives> = plan.choices;
    const program: borrow<Program> = shapes.program;
    const callee = target.callee;
    const source = is<Id<Constant>>(callee) ? program.value(callee) : null;
    if (source !== null && !is<CallableConstant>(source)) {
        return null;
    }
    const type = is<Id<Constant>>(callee)
        ? is<CallableConstant>(source)
            ? source.type
            : null
        : rows.slot(callee).type;
    if (type === null) {
        return null;
    }
    let invoke = invocation(choices, type, target);
    if (invoke === null) {
        return null;
    }
    if (!invoke.direct || (!invoke.native && choices.bodies.code(program, invoke.method).body.captures.count !== 0)) {
        const value = whole(shapes, callee);
        if (value === null) {
            return null;
        }
        invoke.callee = move(value);
    }
    for (let i: uint32 = 0; i < operation.inputs.count; i += 1) {
        const parameterType = program.types.parameterType(type, i);
        const parameterAccess = program.types.parameterAccess(type, i);
        let value = argumentValue(shapes, rows.taken(rows.at(operation.inputs, i)), parameterAccess.read());
        if (value === null) {
            return null;
        }
        if (is<Reference>(value) && parameterAccess.owned() && storage(shapes, parameterType)) {
            value.take = true;
        }
        const descriptor = loan(program, parameterType, parameterAccess.read());
        if (descriptor) {
            if (!is<Reference>(value)) {
                return null;
            }
            value.lend = lend(rows, value);
        }
        invoke.modes.push(
            !descriptor && is<Reference>(value) && !carried(program, parameterType, parameterAccess.read())
                ? mode(parameterAccess, !value.constant && routine.slots[value.slot].type.interior)
                : "",
        );
        invoke.arguments.push(move(value));
    }
    const output = program.types.resultType(type);
    const gives = program.types.resultBinding(type).access.value();
    const bind =
        !gives &&
        !loan(program, output, program.types.resultBinding(type).access.read()) &&
        !carried(program, output, program.types.resultBinding(type).access.read());
    invoke.address = bind;
    const result = operation.result;
    let assign = new Assign(result === null ? null : result.position, move(invoke));
    assign.bind = bind;
    assign.install = gives && storage(shapes, output);
    return move(assign);
}
