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
import type { SelectedKernels } from "@program/targets/control/select";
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
    /** [lld] Number the closures in OutputOrder.bodies by declared type, including DeviceCode. Host submission needs the value and its release tag even for a device-only body. Only called filters the native dispatch arms. Use facts.index.constant, delivery and ownsDelivery with facts.outside and facts.dispatch for the demanded alternatives. */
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
