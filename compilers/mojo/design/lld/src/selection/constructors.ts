import type { SelectedBody } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/control/select";
import type { Order } from "./order.js";
/** [lld] Number a fieldwise constructor only for a type assembled from all fields. */
/** [lld]
 * Owns: Naming selected constructors by the declared receiver and instance.
 * Excludes: Prescanning builds for structural constructor demand.
 */

import { design } from "../../design.js";
import type { InstanceId } from "@core/storage/key";
import type { borrow, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { TypeId } from "@types/rows/type-rows";

export class Constructors {
    constructor(program: Program, order: OutputOrder, records: RecordUses) {
        design();
    }

    type(id: InstanceId): TypeId | null {
        design();
    }

    number(id: InstanceId): uint32 {
        design();
    }
    first(type: TypeId): InstanceId | null {
        design();
    }
    after(id: InstanceId): InstanceId | null {
        design();
    }

    /** [lld] Reserve an all-fields overload after the authored constructors. */
    whole(type: TypeId): uint32 | null {
        design();
    }
}

export class RecordUses {
    /** [lld] Visit each selected body once, by domain and number. Record aggregate constants, whole constructions, owned spreads and destructures, partial field moves and the fields of a device zero. */
    constructor(program: Program, selection: Selection) {
        design();
    }

    /** [lld] The order already computed for this body and domain. */
    order(body: SelectedBody): borrow<Order, this> {
        design();
    }

    /** [lld] Whether any operation uses the constructor taking all fields. */
    builds(type: TypeId): boolean {
        design();
    }

    /** [lld] Whether a host operation can consume the fields together. */
    opens(type: TypeId): boolean {
        design();
    }
}
