/** [lld]
 * Owns: Storage of closed environments from supplied captures.
 * Excludes: Walking producer operations or computing the suppliers of a job.
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, borrow, mut, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Releasing } from "./release.js";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { ClosureId } from "@core/storage/key";
import type { Outside } from "@program/types/outside";
import type { Selection } from "@program/targets/publication/select";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] Native origin parameters and release convention of one selected closure. A borrowed member can introduce origins but never an owned end. */
export class CaptureConvention implements ImplicitlyCopyable {
    readonly reads: boolean;
    readonly changes: boolean;
    readonly planned: boolean;
    readonly looped: boolean;
    readonly throwing: boolean;
    constructor(reads: boolean, changes: boolean, planned: boolean, looped: boolean, throwing: boolean) {
        design();
    }
}

/** [lld] Physical forms for selected callables. Shared owns their rights, retention and ends. */
export class Environments {
    private readonly facts: borrow<Selection, selection>;
    /** [lld] Reserve names and representation choices from the selected type and signature facts. */
    constructor(selection: Selection) {
        design();
    }
    /** [lld] Walk Selection.environment(key) in order once after computing origin requirements and release layouts. Use the capture count for native record presence. Decide required ends, both origin modes including nested types, native release, executor and failure together. The escape of a nested capture binding concerns uses in the nested body. It cannot prove that the constructing call outlives the environment. A worker reads the selected suppliers on its own call. For a function that is called once also record each owned capture that needs an end: the call takes it, and the function value can still end without a call. */
    capture(
        this: mut<Environments>,
        program: Program,
        key: ClosureId,
        reads: Uint32Vector,
        changes: Uint32Vector,
        releasing: Releasing,
    ): void {
        design();
    }
    /** [lld] Return the closed convention without visiting captures again. */
    convention(id: ClosureId): CaptureConvention {
        design();
    }
    /** [lld] Use the selected host signature capture at this position and its Storage.movesOutOfCapture. Only such a capture needs to represent a vacant interval inside the surviving environment. An environment used only for a device launch has no host capture moves. The same holds for each owned capture of a function that is called once: a call takes it, and the function value can still end without a call. */
    kept(id: ClosureId, position: uint32): boolean {
        design();
    }
    /** [lld] Choose the concrete adapter for a selected boundary. */
    functionObject(type: TypeId, outside: Outside): boolean {
        design();
    }
}
