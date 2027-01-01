import { design } from "../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import { type Shapes } from "./model/shape.js";

export class FixedTypes {
    /** [lld] Share immutable layouts only from affirmative containment, identity, access and end facts. Keep an independent copy when the permission is absent. */
    constructor(program: Program, shapes: Shapes, selected: Selection) {
        design();
    }

    fixed(type: TypeId): boolean {
        design();
    }
}
