import { Id } from "@base/identity/id";
import type { BodyRows } from "@core/bodies/body";
import { placeValue } from "../values/place.js";
import { type Constant } from "@core/storage/constant";
import type { Operand, Taken } from "@core/storage/place";
import type { Program } from "@program/rows/program";
import { constantOperand } from "../values/constant.js";
import { type Operand as Value, Reference } from "../../tree/expression.js";

export function operand(program: Program, rows: BodyRows, value: Operand): Value | null {
    if (is<Id<Constant>>(value)) return constantOperand(program, value);
    return placeValue(program, rows, value);
}

export function whole(program: Program, value: Taken): Value | null {
    if (is<Id<Constant>>(value)) return constantOperand(program, value);
    return new Reference(value.position);
}
