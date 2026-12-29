import { design } from "../../../design.js";
import type { Shapes } from "../../layout/size.js";
import type { Body } from "@core/bodies/body";
import { Join } from "@core/operations/build";
import { Assign } from "../../tree/statement.js";

export function joinText(shapes: Shapes, rows: Body, row: Join, skipFirst: boolean): Assign | null {
    design();
}
