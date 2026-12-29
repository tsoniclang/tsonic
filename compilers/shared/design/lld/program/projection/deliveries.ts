/** [lld]
 * Owns: Pairs of a class and an interface, the order of the members and their implementations
 * Excludes: Looking up a member by spelling
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { type DeliveryId, DeliveryKey, InstanceKey } from "../../core/storage/key.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type TypeId } from "../../types/rows/type-rows.js";

export function requirements(bindings: Bindings, owner: DeclarationId): IdList<Declaration> {
    design();
}

export function slotOf(bindings: Bindings, member: DeclarationId): uint32 {
    design();
}

export function implementations(
    bindings: Bindings,
    headers: Headers,
    key: DeliveryKey,
    claim: NodeId,
): List<InstanceKey> {
    design();
}

export class Deliveries {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    at(id: DeliveryId): borrow<DeliveryKey, this> {
        design();
    }

    claim(id: DeliveryId): NodeId {
        design();
    }

    lookup(concrete: TypeId, seen: TypeId): DeliveryId {
        design();
    }

    intern(this: mut<Deliveries>, key: DeliveryKey, claim: NodeId): DeliveryId {
        design();
    }
}
