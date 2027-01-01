/** [lld]
 * Owns: Native tags for reached closures, constants and interface deliveries.
 * Excludes: Reconstructing suppliers, reachability or ownership from uses.
 */

import { design } from "../../design.js";
import type { ConstantId } from "@core/storage/constant";
import type { ClosureId, DeliveryId, ExternalId, InstanceId } from "@core/storage/key";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { SelectedKernels } from "@program/targets/publication/select";
import type { OutputOrder } from "./exports.js";
import type { TypeId } from "@types/rows/type-rows";

export class Callable implements ImplicitlyCopyable {
    readonly target: ClosureId | InstanceId | DeliveryId | ExternalId;
    readonly number: uint32;

    constructor(target: ClosureId | InstanceId | DeliveryId | ExternalId, number: uint32) {
        design();
    }
}

export class Callables {
    /** [lld] Use the closed callable and delivery pairs from facts.dispatch. A body keeps its BodyList number, an external follows all bodies and a delivery keeps its original position. Reserve the native code. Exclude direct-only arrows and retain device values for release. Index the same number under every receiving type. Count local read arms for that type using the original ownership and requirements and the receiver's outside demand. */
    constructor(program: Program, order: OutputOrder) {
        design();
    }

    closure(id: ClosureId): uint32 {
        design();
    }
    constant(id: ConstantId): uint32 {
        design();
    }
    delivery(id: DeliveryId): uint32 {
        design();
    }
    receivers(type: TypeId): uint32 {
        design();
    }

    owns(id: DeliveryId): boolean {
        design();
    }

    called(program: Program, type: TypeId, selected: SelectedKernels): List<Callable> {
        design();
    }

    of(type: TypeId): List<Callable> {
        design();
    }
}
