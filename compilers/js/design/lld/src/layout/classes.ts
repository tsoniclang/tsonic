import { design } from "../../design.js";
import type { FixedTypes } from "./fixed.js";
import type { Shapes } from "./model/shape.js";
import type { Releasing } from "@program/targets/releasing";
import type { DeliveryId, InstanceId } from "@core/storage/key";
import { type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
import type { TypeId } from "@types/rows/type-rows";

export class Classes {
    /** [lld] Use selected constructors, receiver conventions, fields, deliveries and exposure. A cross-module call alone does not require a free binding. Keep every independent callable binding. Require affirmative evidence for a private class and method ABI. Otherwise use ordinary data and a free function. */
    /** [lld] Select unique constructors before placing methods. A fixed copy or opaque transfer retains the prototype. Reject supplied, cloned or independently copied data. For a mutable receiver, including an end hook, use the same direct argument decision as the caller. A receiver needing an address or replacement, or a separate callable binding, keeps a free function. */
    constructor(
        program: Program,
        selection: Selection,
        shapes: Shapes,
        releasing: Releasing,
        fixed: FixedTypes,
        worker: boolean,
    ) {
        design();
    }

    /** [lld] Read the common delivery for a private direct receiver. Check each receiving view against all its selected deliveries. Spread the need for a table both ways over the actual view conversions, including an endpoint without a private receiver. Null keeps the shared view table convention. */
    direct(type: TypeId): DeliveryId | null {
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

    /** [lld] The one name chosen for this prototype, with a shared instance stem for competing closed methods and a free suffix only on collision. */
    name(id: InstanceId): string {
        design();
    }
}
