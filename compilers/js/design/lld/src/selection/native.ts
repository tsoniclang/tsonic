import type { Selection } from "@program/targets/publication/select";
import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { type mut, type uint32 } from "@platform/core";
import { type Shapes } from "../layout/model/shape.js";
import { type Conversions } from "./conversion.js";

export class NativeValues {
    constructor(program: Program, selection: Selection, shapes: Shapes, conversions: mut<Conversions>) {
        design();
    }

    /** [lld] Include callback call and release loans, fixed half arrays and their containing values. Preserve the byte view and replaceable places. */
    changes(type: TypeId): boolean {
        design();
    }
    holdsTask(type: TypeId): boolean {
        design();
    }
    at(type: TypeId): uint32 {
        design();
    }
}
