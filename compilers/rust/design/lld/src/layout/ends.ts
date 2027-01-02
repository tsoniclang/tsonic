import type { Groups } from "@program/targets/needs/groups";
/** [lld]
 * Owns: Classification of physical Rust destruction before selecting generic representatives.
 * Compute boxing and copy facts from actual storage edges. Add native release work to shared's
 * selected ends. Plan queue identities before checking direct descent. Propagate observable
 * ordering on the owned graph. Both refinement and emission consume the same decisions.
 * A generic owner can use native Drop only if its hook is callable for all receiver
 * arguments of the declaration without an added bound. Select explicit release
 * otherwise, before propagating ordered work to the containing storage.
 * After selection project each foreign operation through the stored type arguments of retained layouts.
 * Index a marked slot at its position plus one and reserve zero for the whole layout. Reuse this relation for calls and field ends.
 * Excludes: Reconstructing program cleanup, comparing release paths or claiming emitted names.
 */
import { design } from "../../design.js";
import type { borrow, mut, origins, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import type { Releasing } from "@program/targets/releasing";
import type { IdList } from "@base/identity/list";
import type { PairIndex } from "@base/identity/pair-index";
import type { Definitions } from "@program/targets/definitions";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Boxes } from "./box.js";

export class EndPlan {
    readonly selection: borrow<Selection, selection>;
    readonly releasing: origins<Releasing, selection>;
    readonly boxes: Boxes;
    constructor(program: Program, selection: Selection) {
        design();
    }
    /** [lld] Require an explicit end for an owner whose selected hook cannot implement unconditional Drop. */
    requireHook(this: mut<EndPlan>, owner: TypeId): void {
        design();
    }
    /** [lld] Propagate all newly required ordered ends through owned fields before classifying the next layouts. */
    propagate(this: mut<EndPlan>): void {
        design();
    }
    /** [lld] Return zero for native destruction and distinguish the physical operation of an explicit end. */
    operation(type: TypeId): uint32 {
        design();
    }
    /** [lld] Whether a permitted copy is a bitwise Rust copy. */
    bitwise(type: TypeId): boolean {
        design();
    }
    /** [lld] Whether there is both physical work and a selected release. */
    ends(type: TypeId): boolean {
        design();
    }
    /** [lld] Whether this release takes the caller's executor. */
    caller(type: TypeId): boolean {
        design();
    }
    /** [lld] The recursive group selected for this release convention. */
    stepGroup(type: TypeId): uint32 | null {
        design();
    }
    /** [lld] Whether a selected structure already emits a consuming end, even if ordinary calls can simply drop it. */
    consumingEnd(type: TypeId): boolean {
        design();
    }
    /** [lld] All reachable physical actions are ordinary Rust destruction. */
    nativeEnd(type: TypeId): boolean {
        design();
    }
    /** [lld] Identify a single recursive descent among otherwise bitwise fields. */
    descendingField(type: TypeId): uint32 | null {
        design();
    }
    /** [lld] The selected recursive descent can be expressed by Rust Drop. */
    nativeDescent(type: TypeId): boolean {
        design();
    }
    /** [lld] A selected hook can run under Rust Drop without changing field moves or failure. */
    drops(program: Program, type: TypeId): boolean {
        design();
    }
}

/** [lld] Follow each runtime optional, list and array to the subject supplying the operation. Carry its witness unchanged. The native cell is transparent on this path. */
export function endSubject(program: Program, argumentType: TypeId): TypeId {
    design();
}

/** [lld] Close foreign operation demand over selected type applications, including recursive references to the same layout. */
export function endLinks(
    program: Program,
    source: Definitions,
    groups: Groups,
    types: IdList<TypeRow>,
    foreign: PairIndex,
): PairIndex {
    design();
}
