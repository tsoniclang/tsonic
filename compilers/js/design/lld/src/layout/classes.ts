import { design } from "../../design.js";
import type { Releasing } from "@program/targets/releasing";
import type { DeliveryId, InstanceId } from "@core/storage/key";
import { type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import type { TypeId } from "@types/rows/type-rows";
import type { ObjectInputs } from "./loans/forms.js";

export class Classes {
    constructor(program: Program, selected: Selection, inputs: ObjectInputs, releasing: Releasing) {
        design();
    }

    delivery(type: TypeId): DeliveryId | null {
        design();
    }

    maker(type: TypeId): InstanceId | null {
        design();
    }

    constructs(program: Program, id: InstanceId): boolean {
        design();
    }

    first(type: TypeId): uint32 {
        design();
    }
    after(cursor: uint32): uint32 {
        design();
    }
    method(body: uint32): boolean {
        design();
    }

    name(program: Program, id: InstanceId): string {
        design();
    }
}
