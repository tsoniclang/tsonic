import { design } from "../../design.js";
import type { Releasing } from "@program/targets/releasing";
import type { DeliveryId, InstanceId } from "@core/storage/key";
import { type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
import type { TypeId } from "@types/rows/type-rows";

export class Classes {
    /** [lld] Use selected constructors, receiver conventions, fields, deliveries and exposure. Require affirmative evidence for a private class and method ABI. Otherwise use ordinary data and a free function. */
    constructor(program: Program, selected: Selection, releasing: Releasing) {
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
