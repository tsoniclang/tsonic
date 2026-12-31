/** [lld]
 * Owns: Index the selected suppliers of function values and interface requirements for all caller queries
 * Number the common graph without constant values. A callable constant connects
 * its supplier directly to the value type. Only the graph of invocations needs
 * nodes for reading constants and their components.
 * Excludes: Classifying failures or task starts
 */

import { design } from "../../../design.js";
import type { PairIndex } from "../../../base/identity/pair-index.js";
import { Id } from "../../../base/identity/id.js";
import type { Body } from "../../../core/bodies/body.js";
import type { ValueTarget } from "../../../core/operations/call.js";
import type { SlotId } from "../../../core/storage/slot.js";
import { type ClosureId, type DeliveryId, type ExternalId } from "../../../core/storage/key.js";
import type { Requirement } from "../../../core/storage/layout.js";
import type { Taken } from "../../../core/storage/place.js";
import { type ImplicitlyCopyable, type uint32 } from "../../../platform/core.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { BodyList } from "../../rows/body-list.js";
import type { DemandIndex } from "../../rows/demand.js";
import type { Program } from "../../rows/program.js";

export class Nodes implements ImplicitlyCopyable {
    readonly native: uint32;
    readonly count: uint32;

    constructor(program: Program, bodies: BodyList) {
        design();
    }

    release(type: TypeId): uint32 {
        design();
    }
    value(type: TypeId): uint32 {
        design();
    }
    external(id: ExternalId): uint32 {
        design();
    }
    requirement(id: Id<Requirement>): uint32 {
        design();
    }

    /** [lld]
     * Decode the checked endpoints using the same ranges that assign
     * node numbers. A callable destination requires a body or external
     * supplier. A requirement destination has no callable link.
     */
    decodeCallable(source: uint32, target: uint32): CallableLink | null {
        design();
    }
}

export function valueType(program: Program, rows: Body, value: Taken): TypeId | null {
    design();
}

/** [lld] One selected supplier and a callable type it can reach. */
export class CallableLink implements ImplicitlyCopyable {
    readonly type: TypeId;
    /** [lld] A selected body number for an instance or closure, or the external's own identity. */
    readonly supplier: uint32 | ExternalId;

    constructor(type: TypeId, supplier: uint32 | ExternalId) {
        design();
    }
}

export class Dispatch {
    /** [lld]
     * One closure identity per selected (body, local slot) with exactly one
     * reached whole construction. Index direct builds and whole writes of
     * a single build. A second write disqualifies the slot. A loan by
     * itself rules out direct calling but does not establish replacement.
     */
    readonly locals: PairIndex;
    readonly nodes: Nodes;

    /** [lld]
     * Seed with selected callable constants, reached closure builds and
     * selected interface deliveries. Follow reached conversions forward.
     * Append a supplier and destination only on first discovery. Process
     * appended rows in turn, so repeated paths and cycles terminate.
     * Keep the direct conversion pairs unchanged. Link each implementation
     * by slot to the requirement of every receiving interface view.
     */
    constructor(program: Program, bodies: BodyList, selected: DemandIndex | null) {
        design();
    }

    /** [lld]
     * Index each selected local with one closure construction and at least
     * one reached invocation. Require every use to call it, directly or
     * through a whole load into an unnamed slot used solely as a callee.
     * Passing, returning, capturing or storing the value bars direct calls.
     * Preserve cleanup and capture duties. Storage publishes this decision.
     */
    directCallOnly(body: uint32, slot: SlotId): boolean {
        design();
    }

    /** [lld]
     * Resolve the actual callee slot through that same index. Return the
     * known closure only for a direct-call binding or its proven callee
     * load. Otherwise demand and publication use the callable type.
     */
    directClosure(body: uint32, target: ValueTarget): ClosureId | null {
        design();
    }

    /** [lld] Whether the selected supplier reaches this exact callable type. */
    supplies(source: uint32, type: TypeId): boolean {
        design();
    }

    indirectCaller(body: uint32): boolean {
        design();
    }
    /** [lld] All distinct supplier links, including converted values and requirement implementations. */
    count(): uint32 {
        design();
    }
    /** [lld]
     * Decode one existing link in constant time. For a callable value
     * return its exact type and the body number or ExternalId which
     * supplies it. Other destinations, including requirements, return
     * null. Preserve the checked link bounds. Keep both node ranges
     * and their decoding inside dispatch. Widening pairs remain separate.
     */
    callable(link: uint32): CallableLink | null {
        design();
    }
    source(link: uint32): uint32 {
        design();
    }
    target(link: uint32): uint32 {
        design();
    }

    /** [lld] Count each selected delivery once per view it can reach, even with no requirements. */
    deliveryCount(): uint32 {
        design();
    }
    /** [lld] The original checked delivery. Preserve its runtime identity through conversion. */
    deliveryId(index: uint32): DeliveryId {
        design();
    }
    /** [lld] The interface view that can receive this delivery. */
    deliveryType(index: uint32): TypeId {
        design();
    }

    /** [lld]
     * Distinct direct pairs of callable types from reached Widen operations.
     * Record each nonidentity pair once during the dispatch walk. Keep
     * only actual conversions here. The writer chooses the native adapter.
     */
    callableCount(): uint32 {
        design();
    }
    /** [lld] Callable type supplied before widening. */
    supplierType(pair: uint32): TypeId {
        design();
    }
    /** [lld] Callable type seen after the same widening. */
    seenType(pair: uint32): TypeId {
        design();
    }

    /** [lld]
     * Count distinct direct pairs of interface views at reached nonidentity
     * Widen operations in the same walk as callable pairs. No new concrete
     * supplier or requirement implementation is introduced by this change
     * of view. Each pair is ordered from supplier to seen type.
     */
    interfaceCount(): uint32 {
        design();
    }
    /** [lld] Original interface view, including its guarantees. */
    interfaceSupplier(pair: uint32): TypeId {
        design();
    }
    /** [lld] Interface view after the same widening. */
    interfaceSeen(pair: uint32): TypeId {
        design();
    }
}
