import { design } from "../../../design.js";
import type { Body } from "@core/bodies/body";
import type { Id } from "@base/identity/id";
import type { Shapes } from "../../layout/size.js";
import type { ResultBinding } from "@types/rows/origins";
import { type Slot } from "@core/storage/slot";
import type { PassingMode } from "@types/rows/type-rows";
import { Variable } from "../../tree/routine.js";
import { Type } from "../../tree/type.js";

export function mode(content: PassingMode, interior: boolean): string {
    design();
}

export function variable(slot: Slot, type: Type, origins: ResultBinding, receiver: boolean): Variable {
    design();
}

export function parameter(type: Type, access: PassingMode, scope: uint32, bits: boolean): Variable {
    design();
}

export class ListInputs {
    readonly method: uint32;
    readonly reads: Set<uint32>;

    constructor(shapes: Shapes, method: uint32, body: Body) {
        design();
    }

    select(shapes: Shapes, id: Id<Slot>, slot: Slot, type: Type): Type {
        design();
    }
}
