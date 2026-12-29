/** [lld]
 * Owns: binding a function and its captures at a call
 * Leaves to others: target dispatch
 */

import { design } from "../../design.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Fillers } from "../../core/bodies/fillers.js";
import { Call } from "../../core/operations/call.js";
import type { Origin } from "../../core/storage/origin.js";
import type { Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type mut, type origins, type uint32 } from "../../platform/core.js";
import { BodyList } from "../rows/body-list.js";
import { type KernelLaunch, type Kernels } from "../rows/kernels.js";
import type { Program } from "../rows/program.js";

export class KernelSource {
    readonly program: borrow<Program, program>;
    readonly bindings: borrow<Bindings, bindings>;
    readonly bodies: BodyList;
    readonly native: borrow<PairIndex, native>;

    constructor(program: Program, bindings: Bindings, native: PairIndex) {
        design();
    }
}

export class KernelWork {
    kernels: mut<Kernels, kernels>;
    reports: mut<Reports, reports>;

    constructor(kernels: mut<Kernels>, reports: mut<Reports>) {
        design();
    }
}

export class KernelBody {
    readonly source: borrow<KernelSource, source>;
    readonly owner: uint32;
    readonly environment: uint32;
    readonly index: uint32;
    readonly device: boolean;
    readonly fillers: origins<Fillers, source>;

    constructor(source: KernelSource, body: uint32, environment: uint32, index: uint32, device: boolean) {
        design();
    }
}

export function calleeBody(bodies: BodyList, call: Call): uint32 | null {
    design();
}

export function dynamicFunction(bindings: Bindings, origin: Origin, reports: mut<Reports>): void {
    design();
}

export class Functions {
    constructor() {
        design();
    }

    bind(this: mut<Functions>, kernels: mut<Kernels>, slot: SlotId, fixed: uint32, rest: uint32): uint32 {
        design();
    }

    resolve(
        this: mut<Functions>,
        here: KernelBody,
        work: mut<KernelWork>,
        value: Taken,
        site: Origin,
        depth: uint32,
    ): uint32 | null {
        design();
    }
}

export function collectCaptures(
    context: KernelSource,
    work: mut<KernelWork>,
    fixed: uint32,
    launch: mut<KernelLaunch>,
    depth: uint32,
): boolean {
    design();
}

export function separateHosts(context: KernelSource, kernels: mut<Kernels>): void {
    design();
}
