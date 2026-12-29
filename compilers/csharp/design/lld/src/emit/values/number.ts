import { design } from "../../../design.js";
import type { Shapes } from "../../layout/size.js";
import type { Body } from "@core/bodies/body";
import { Arithmetic, Convert, Unary } from "@core/operations/compute";
import { Assign } from "../../tree/statement.js";

export function binaryNumber(shapes: Shapes, rows: Body, row: Arithmetic): Assign | null {
    design();
}

export function unaryNumber(shapes: Shapes, rows: Body, row: Unary): Assign | null {
    design();
}

export function conversion(shapes: Shapes, rows: Body, row: Convert): Assign | null {
    design();
}
