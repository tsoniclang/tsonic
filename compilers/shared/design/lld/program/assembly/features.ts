/** [lld]
 * Owns: type and operation requirements and the guards under which a device needs them
 * Leaves to others: runtime availability
 */

import { design } from "../../design.js";
import type { Operation } from "../../core/operations/operation.js";
import { type PlaceId } from "../../core/storage/place.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { type Kind } from "../../types/domains/domains.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { KernelChecks, KernelPlan } from "../rows/kernel-checks.js";
import type { External } from "../rows/boundary.js";
import type { Program } from "../rows/program.js";

export function numberFeature(kind: Kind): string | null {
    design();
}

export function nativeFeatures(program: Program, item: External, plan: mut<KernelPlan>, guard: uint32): boolean {
    design();
}

export class DeviceTypes {
    private readonly program: borrow<Program, program>;
    plan: KernelPlan;

    constructor(program: Program) {
        design();
    }

    accepts(this: mut<DeviceTypes>, root: TypeId, guard: uint32, site: Span, reports: mut<Reports>): boolean {
        design();
    }
}

export function transferred(operation: Operation | null): PlaceId | null {
    design();
}

export function inspectChoices(program: Program, body: uint32): KernelChecks {
    design();
}
