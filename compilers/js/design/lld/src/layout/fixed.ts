import { design } from "../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { type Shapes } from "./model/shape.js";

export class FixedTypes {
    constructor(program: Program, shapes: Shapes, selected: Selection) {
        design();
    }

    fixed(type: TypeId): boolean {
        design();
    }
}
