import { design } from "../../../design.js";
import type { Shapes } from "../../layout/size.js";
import type { Body } from "@core/bodies/body";
import { type ArrayBuild, ArrayFill } from "@core/operations/build";
import type { Routine } from "../../tree/routine.js";

export function array(shapes: Shapes, rows: Body, row: ArrayBuild | ArrayFill, routine: mut<Routine>): boolean {
    design();
}
