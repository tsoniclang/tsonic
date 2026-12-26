import { Id } from "@base/identity/id";
import type { BodyRows } from "@core/bodies/body";
import { placeValue } from "../values/place.js";
import type { ModuleConstantKey } from "@core/storage/key";
import { type Constant, type ConstantId, ScalarConstant } from "@core/storage/constant";
import type { Operand, Taken } from "@core/storage/place";
import type { Program } from "@program/rows/program";
import { plainType } from "../../layout/shape.js";
import { Literal, type Operand as Value, Reference } from "../../tree/expression.js";

function constantOperand(program: Program, id: ConstantId): Literal | null {
    const row = program.rows.constants.at(id);
    if (!is<ScalarConstant>(row)) return null;
    const type = plainType(row.value.kind);
    if (type === null) return null;
    return new Literal(type, row.value.bits.high, row.value.bits.low);
}

export function operand(program: Program, rows: BodyRows, value: Operand): Value | null {
    if (is<Id<Constant>>(value)) return constantOperand(program, value);
    const place = rows.places.at(value);
    const root = place.root;
    if (is<Id<ModuleConstantKey>>(root) && place.steps.count === 0) return constantOperand(program, program.rows.moduleConstants.at(root).value);
    return placeValue(program, rows, value);
}

export function whole(program: Program, value: Taken): Value | null {
    if (is<Id<Constant>>(value)) return constantOperand(program, value);
    return new Reference(value.position);
}
