import { design } from "../../../design.js";
import type { Shapes } from "../../layout/size.js";
import type { Body } from "@core/bodies/body";
import type { Operand, Taken } from "@core/storage/place";
import { type Operand as Value } from "../../tree/expression.js";

export function operand(shapes: Shapes, rows: Body, value: Operand): Value | null {
    design();
}

export function whole(shapes: Shapes, value: Taken): Value | null {
    design();
}

export function argumentValue(shapes: Shapes, value: Taken, read: boolean): Value | null {
    design();
}
