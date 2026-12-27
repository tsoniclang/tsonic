import type { Shapes } from "../../layout/size.js";
import { loan, lend, carried } from "../../layout/loan.js";
import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import type { Call, ValueTarget } from "@core/operations/call";
import { CallableConstant, type Constant } from "@core/storage/constant";
import { BodyList } from "@program/rows/body-list";
import type { ClosureKey, ExternalKey, InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { storage } from "../../layout/shape.js";
import { Invoke, Reference } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { argumentValue, whole } from "../slots/operand.js";
import { mode } from "../slots/variable.js";

export function valueCall(shapes: Shapes, rows: Body, operation: Call, target: ValueTarget): Assign | null {
    const program: borrow<Program> = shapes.program;
    const callee = target.callee;
    const known = target.known;
    if (known !== null && !is<Id<InstanceKey>>(known) && !is<Id<ClosureKey>>(known) && !is<Id<ExternalKey>>(known)) return null;
    const source = is<Id<Constant>>(callee) ? program.value(callee) : null;
    if (source !== null && !is<CallableConstant>(source)) return null;
    const type = is<Id<Constant>>(callee) ? (is<CallableConstant>(source) ? source.type : null) : rows.slot(callee).type;
    if (type === null) return null;
    const bodies: borrow<BodyList> = shapes.selected.bodies;
    const method = is<Id<ClosureKey>>(known) ? bodies.closure(known) : known === null ? type.position : known.position;
    let invoke = new Invoke(method);
    invoke.direct = known !== null;
    invoke.native = is<Id<ExternalKey>>(known);
    if (known === null || (is<Id<ClosureKey>>(known) && program.closure(known).code.body.captures.count !== 0)) {
        const value = whole(shapes, callee);
        if (value === null) return null;
        invoke.callee = move(value);
    }
    for (let i: uint32 = 0; i < operation.inputs.count; i += 1) {
        const parameterType = program.types.parameterType(type, i);
        const parameterAccess = program.types.parameterAccess(type, i);
        let value = argumentValue(shapes, rows.taken(rows.at(operation.inputs, i)), parameterAccess.read());
        if (value === null) return null;
        if (is<Reference>(value) && parameterAccess.owned() && storage(shapes, parameterType)) value.take = true;
        const descriptor = loan(program, parameterType, parameterAccess.read());
        if (descriptor) {
            if (!is<Reference>(value)) return null;
            value.lend = lend(rows, value);
        }
        invoke.modes.add(!descriptor && is<Reference>(value) && !carried(program, parameterType, parameterAccess.read()) ? mode(parameterAccess) : "");
        invoke.arguments.add(move(value));
    }
    const output = program.types.resultType(type);
    const gives = program.types.resultBinding(type).access.value();
    const bind = !gives && !loan(program, output, program.types.resultBinding(type).access.read()) && !carried(program, output, program.types.resultBinding(type).access.read());
    invoke.address = bind;
    const result = operation.result;
    let assign = new Assign(result === null ? null : result.position, move(invoke));
    assign.bind = bind;
    assign.install = gives && storage(shapes, output);
    return move(assign);
}
