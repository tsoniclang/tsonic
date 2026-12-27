import type { Shapes } from "../../layout/size.js";
import type { BodyRows } from "@core/bodies/body";
import type { BuiltInTarget, Call } from "@core/operations/call";
import type { Program } from "@program/rows/program";
import { builtAsNumber, builtAsText, builtAsTruth, builtUnknown, builtIsAbsent } from "@types/builtins/operations";
import { kindAbsence, kindString } from "@types/domains/domains";
import { clrHandle } from "../../layout/class.js";
import { plainType } from "../../layout/shape.js";
import type { Routine } from "../../tree/routine.js";
import { Reference, TextCall } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { whole } from "../slots/operand.js";

function method(program: Program, target: BuiltInTarget): string | null {
    const kind = program.types.kind(target.type);
    const part = plainType(kind);
    const built = target.operation;
    if (built.same(builtUnknown)) {
        if (kind.same(kindAbsence)) return "Absent";
        if (kind.same(kindString)) return "WrapText";
        if (clrHandle(program, target.type)) return "WrapHandle";
        return part === null ? null : "Wrap";
    }
    if (built.same(builtAsText)) return "AsText";
    if (built.same(builtAsTruth)) return "AsTruth";
    if (built.same(builtIsAbsent)) return "IsAbsent";
    if (!built.same(builtAsNumber) || part === null) return null;
    return part.keyword === "BFloat" ? "AsBrain" : `AsNumber<${part.keyword}>`;
}

export function unknownCall(shapes: Shapes, rows: BodyRows, call: Call, target: BuiltInTarget, routine: Routine): Assign | null {
    const program: borrow<Program> = shapes.program;
    const slot = call.result;
    const name = method(program, target);
    if (slot === null || name === null) return null;
    let expression = new TextCall(name);
    expression.owner = "Managed";
    if (name !== "Absent") {
        let input = whole(shapes, rows.taken.at(rows.pool.at(call.inputs, 0)));
        if (input === null) return null;
        if (is<Reference>(input) && (name === "WrapText" || name === "WrapHandle")) input.take = true;
        expression.arguments.add(move(input));
    }
    const type = routine.slots[slot.position].type;
    if (type.union) expression.optional = type;
    let assign = new Assign(slot.position, move(expression));
    assign.install = type.storage();
    return move(assign);
}
