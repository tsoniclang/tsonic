/** [lld]
 * Owns: Check every packed declaration, also an unused one, and calculate the closed layouts
 * Excludes: Addresses and loans
 * Require the canonical closed uint32 extent. Keep target address and storage limits independent of
 * static equality. No local expression evaluation or open term fallback.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { NumericBits } from "../../platform/bits.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { type Attributes } from "../rows/attributes.js";
import type { PackedStorage } from "../rows/packed.js";
import type { Program } from "../rows/program.js";

export const byteLimit = new NumericBits(0, 0, 4294967295, 4294967295);

export function checkPacking(
    bindings: Bindings,
    tasks: HeaderTasks,
    attributes: Attributes,
    reports: mut<Reports>,
): boolean {
    design();
}

export function hasPacking(attributes: Attributes): boolean {
    design();
}

export class Extent implements ImplicitlyCopyable {
    readonly size: NumericBits;
    readonly alignment: uint32;
    readonly marked: boolean;
    readonly ordinary: uint32 | null;

    constructor(size: NumericBits, alignment: uint32, marked: boolean, ordinary: uint32 | null) {
        design();
    }
}

export class PlacementPlanner {
    output: mut<PackedStorage, output>;

    constructor(program: Program, bindings: Bindings, output: mut<PackedStorage>) {
        design();
    }

    offset(type: TypeId, extent: Extent, position: uint32): NumericBits | null {
        design();
    }

    plan(this: mut<PlacementPlanner>, type: TypeId, site: NodeId, reports: mut<Reports>): Extent | null {
        design();
    }

    publish(this: mut<PlacementPlanner>, reports: mut<Reports>): boolean {
        design();
    }
}
