import { design } from "../../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { uint32 } from "@platform/core";
import { type Shapes } from "./shape.js";

export class Tags {
    constructor(program: Program, shapes: Shapes) {
        design();
    }

    at(arm: TypeId): uint32 {
        design();
    }
}
