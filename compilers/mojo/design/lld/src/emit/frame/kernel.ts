/** [lld]
 * Owns: Output names for selected device instances and launch adapters.
 * Excludes: A second table for matching suppliers, proof instructions or origin searches.
 */

import { design } from "../../../design.js";
import type { PairIndex } from "@base/identity/pair-index";
import type { mut, uint32 } from "@platform/core";
import type { SourceSite, Program } from "@program/rows/program";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { List } from "@platform/list";
import type { PassingMode, TypeId } from "@types/rows/type-rows";

/** [lld] Module-wide symbol tables and common layouts only. */
export class KernelOutput {
    hosts: PairIndex;
    submissions: PairIndex;
    providers: PairIndex;
    forms: PairIndex;
    fixed: PairIndex;
    constructor() {
        design();
    }
    /** [lld] Record a native carrier that cannot be passed as a register. */
    markPacked(this: mut<KernelOutput>, type: uint32): void {
        design();
    }
    /** [lld] Test for that representation. */
    needsPacking(type: uint32): boolean {
        design();
    }
    /** [lld] Within device code a projected register value already represents an address. */
    registerRead(type: TypeId, content: PassingMode): boolean {
        design();
    }
}

/** [lld] Own one leaf of the launch feature tree. Freeze its launch, provider and answers, with fresh routine names, allocation numbers and diagnostic rows. No separate caches for absent helpers. Host submission consumes this same leaf after its device routines. */
export class DeviceVariant {
    readonly launch: uint32;
    readonly provider: string;
    readonly answers: Uint32Vector;
    routines: PairIndex;
    origins: List<SourceSite>;
    messages: List<string>;
    device: boolean;
    constructor(launch: uint32, provider: string, answers: Uint32Vector) {
        design();
    }
    /** [lld] Allocate the next local shared-memory number for this kernel variant. */
    allocation(this: mut<DeviceVariant>): uint32 {
        design();
    }
    /** [lld] Record a selected diagnostic span and message together, returning the native one-based site. */
    place(this: mut<DeviceVariant>, site: SourceSite, message: string): uint32 {
        design();
    }
    /** [lld] Reject a feature the selected launch did not ask. */
    answer(program: Program, feature: string): boolean {
        design();
    }
}
