/** [lld]
 * Owns: Index the selected suppliers of function values and interface requirements for all caller queries
 * Excludes: Classifying failures or task starts
 */

import { design } from "../../../design.js";
import { Id } from "../../../base/identity/id.js";
import type { Body } from "../../../core/bodies/body.js";
import { type Constant } from "../../../core/storage/constant.js";
import { type ExternalId } from "../../../core/storage/key.js";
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
    constant(id: Id<Constant>): uint32 {
        design();
    }
    external(id: ExternalId): uint32 {
        design();
    }
    requirement(id: Id<Requirement>): uint32 {
        design();
    }
}

export function valueType(program: Program, rows: Body, value: Taken): TypeId | null {
    design();
}

export class Dispatch {
    readonly nodes: Nodes;

    constructor(program: Program, bodies: BodyList, selected: DemandIndex | null) {
        design();
    }

    /** [lld] Whether the selected supplier reaches this exact callable type. */
    supplies(source: uint32, type: TypeId): boolean {
        design();
    }

    indirectCaller(body: uint32): boolean {
        design();
    }
    count(): uint32 {
        design();
    }
    source(link: uint32): uint32 {
        design();
    }
    target(link: uint32): uint32 {
        design();
    }

    /** [lld]
     * Distinct direct pairs of callable types from reached Widen operations.
     * Record each nonidentity pair once during the dispatch walk. Do not
     * compute a transitive closure or choose a native adapter here.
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
}
