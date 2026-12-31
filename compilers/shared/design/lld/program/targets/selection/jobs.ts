/** [lld]
 * Owns: Follow original callable supplies through arguments, results, captures and record fields.
 *   Give each observed field of a slot its own node. Propagate the projection back across
 *   transfers of the parent, including nested projections, until no edge or field is new.
 *   Each changing place reads its reaching writes. At a field store inherit only the
 *   unaffected paths. Unpacking consumes the corresponding layout positions.
 *   Preserve the call identity on projections. Match each result path to the actuals
 *   of that call, sharing the finite return-to-input relation across recursive visits.
 *   Supplier identifies the invoked body for both discovery and selected input reads.
 *   Outside and writable aliases make the affected path unknown. Do not expand every path
 *   of an aggregate type. Choose the checked job call separately at each submission.
 * Excludes: Launching jobs or reading a completed selection
 */

import { design } from "../../../design.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { InstanceId } from "../../../core/storage/key.js";
import type { Taken } from "../../../core/storage/place.js";
import { type SlotId } from "../../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../../platform/core.js";
import { type List } from "../../../platform/list.js";
import { type BodyList } from "../../rows/body-list.js";
import type { TypeContents } from "../../types/type-contents.js";
import type { Program } from "../../rows/program.js";
import type { DemandIndex, UseSite } from "../../rows/demand.js";
import type { Dispatch } from "./dispatch.js";
import type { Context } from "./cycles.js";
import type { Reached } from "./invocations.js";

export class SupplyScope {
    readonly bodies: borrow<BodyList, bodies>;
    readonly index: borrow<DemandIndex, index>;
    readonly dispatch: borrow<Dispatch, dispatch>;

    readonly contents: borrow<TypeContents, contents>;

    constructor(bodies: BodyList, index: DemandIndex, dispatch: Dispatch, contents: TypeContents) {
        design();
    }
}

export class Supplier implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly source: OperationId | InstanceId;
    readonly value: Taken;
    readonly operation: OperationId | null;
    readonly position: uint32;

    constructor(
        body: uint32,
        source: OperationId | InstanceId,
        value: Taken,
        operation: OperationId | null,
        position: uint32,
    ) {
        design();
    }
    invocation(program: Program, bodies: BodyList): uint32 {
        design();
    }
}

export class SupplyGraph {
    constructor(program: Program, selection: SupplyScope) {
        design();
    }

    /** [lld]
     * Follow the existing reaching definitions, call labels, captures,
     * conversions and projections for this occurrence. For storage only,
     * follow optional callable payloads and their present arm. An absent
     * constant and a driver-owned supply have no authored body. Give an
     * empty list for these witnessed roots, null for an unresolved path
     * or a cycle without a root. Preserve ordinary resolve and job results.
     * Driver roots are frame inputs 0 and 1, and install inputs 1 and 2
     * (kept detach and optional question) and 3 (delivery). Never grant
     * this to registration input 0, an additional unknown caller or a
     * writable alias. Include all ordinary calls even at a driver input.
     */
    stored(program: Program, body: uint32, value: Taken, operation: OperationId | null): List<Supplier> | null {
        design();
    }

    carriesJob(body: uint32, slot: SlotId): boolean {
        design();
    }

    resolve(program: Program, body: uint32, value: Taken, operation: OperationId | null): List<Supplier> | null {
        design();
    }
}

export class Jobs {
    // The failed deferred call, even if a driver request failed in the same round.
    issue: UseSite | null;
    /** [lld] Distinguish a needed but unregistered worker from an unresolved supplier at this site. */
    missingWorker: boolean;

    constructor() {
        design();
    }

    defer(this: mut<Jobs>, context: Context, target: InstanceId, site: UseSite): boolean {
        design();
    }

    /** [lld] Record the original external receiver submission for the same supplier decision. */
    bounded(this: mut<Jobs>, site: UseSite): void {
        design();
    }

    count(): uint32 {
        design();
    }
    site(at: uint32): UseSite {
        design();
    }
    /** [lld] Direct bounded dispatch has no extra entry. Close all other choices before the next round. */
    choice(at: uint32): InstanceId | null {
        design();
    }

    install(index: mut<DemandIndex>): void {
        design();
    }

    close(this: mut<Jobs>, context: Context, index: DemandIndex, dispatch: Dispatch, executor: Reached): void {
        design();
    }
}
