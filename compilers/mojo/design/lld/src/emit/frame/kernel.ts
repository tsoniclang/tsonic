/** [lld]
 * Owns: Output names for selected device instances and launch adapters.
 * Excludes: A second table for matching suppliers, proof instructions or origin searches.
 */

import { design } from "../../../design.js";
import type { PairIndex } from "@base/identity/pair-index";
import type { mut, uint32 } from "@platform/core";
import type { SourceSite, Program } from "@program/rows/program";
import type { Invocation } from "@program/targets/control/bodies";
import type { Id } from "@base/identity/id";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { List } from "@platform/list";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import type { Expression } from "../../tree/expression.js";

/** [lld] One set of native symbols per selected device binding. */
export class KernelOutput {
    /** [lld] Already requested device helper declarations. */
    routines: PairIndex;
    /** [lld] Host wrappers keyed by the selected launch identity. */
    submissions: PairIndex;
    /** [lld] The native position input of the active kernel. */
    position: Id<Expression> | null;
    constructor() {
        design();
    }
    /** [lld] Keep the original span for each device failure report. */
    allocation(this: mut<KernelOutput>, site: SourceSite): uint32 {
        design();
    }
    /** [lld] Request a typed helper for Invocation.device. Only a selected device edge supplies that number. */
    routine(call: Invocation): uint32 {
        design();
    }
    /** [lld] Use the selected device position without a host input. */
    at(): Id<Expression> {
        design();
    }

    /** [lld] Native names of selected host specializations. */
    hosts: PairIndex;

    /** [lld] Active host specialization, if any. */
    host: uint32 | null;

    /** [lld] Active selected launch, if any. */
    launch: uint32 | null;

    /** [lld] Active device variant, if any. */
    device: uint32 | null;

    /** [lld] Native provider identifier for this variant. */
    provider: string;

    /** [lld] Register layouts for native device values. */
    forms: PairIndex;

    /** [lld] Selected fixed device arguments. */
    fixed: PairIndex;

    /** [lld] Feature answers supplied for the current launch. */
    answers: Uint32Vector;

    /** [lld] Native diagnostic positions in this variant. */
    places: PairIndex;

    /** [lld] Native bounds helpers requested by this variant. */
    bounds: PairIndex;

    /** [lld] Source spans for the active variant. */
    origins: List<SourceSite>;

    /** [lld] Diagnostic text for the active variant. */
    messages: List<string>;

    /** [lld] Provider names for emitted specializations. */
    providers: PairIndex;

    /** [lld] Record a register form requiring a capture carrier. */
    markPacked(this: mut<KernelOutput>, type: uint32): void {
        design();
    }

    /** [lld] Query the recorded register representation. */
    needsPacking(type: uint32): boolean {
        design();
    }

    /** [lld] Pass projected register addresses directly for read loans. */
    registerRead(type: TypeId, content: PassingMode): boolean {
        design();
    }

    /** [lld] Start a fresh set of symbols and diagnostics for one variant. */
    variant(this: mut<KernelOutput>): void {
        design();
    }

    /** [lld] Read the requested launch feature and reject an absent answer. */
    answer(program: Program, feature: string): boolean {
        design();
    }
}
