import type { InstanceId } from "@core/storage/key";
import type { Groups } from "@program/targets/needs/groups";
/** [lld]
 * Share the marker choice for each published end and operation across its open suppliers, including callers that see only ordinary arguments.
 * Owns: Classification of physical Rust destruction before selecting generic representatives.
 * Compute boxing and copy facts from actual storage edges. Add native release work to shared's
 * selected ends. Plan queue identities before checking direct descent. Propagate observable
 * ordering on the owned graph. Both refinement and emission consume the same decisions.
 * A generic owner can use native Drop only if its hook is callable for all receiver
 * arguments of the declaration without an added bound. Select explicit release
 * otherwise, before propagating ordered work to the containing storage.
 * Use a separate key for each argument and operation. A local application with an implementation of its own stops projection.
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

/** [lld] Query a selected operation at its zero-based argument position. */
export function endLink(links: PairIndex, owner: TypeId, slot: uint32, fails: boolean): boolean {
    design();
}

/** [lld] Mark a selected argument when a delegating chain reaches a foreign leaf for the requested operation. A local class retains the marker inside its own implementation. */
export function endLinks(
    program: Program,
    source: Definitions,
    groups: Groups,
    types: IdList<TypeRow>,
    foreign: PairIndex,
): PairIndex {
    design();
}

/** [lld] Select one marker convention per shared end and operation. Only the shared solver identifies corresponding obligations. */
export function endPolicies(groups: Groups, demands: PairIndex, foreign: PairIndex, origins: PairIndex): PairIndex {
    design();
}

/** [lld] Differences between a selected representative and its family, by parameter and by stored position. */
export class Variation {
    varying: PairIndex;
    explicit: PairIndex;
    places: PairIndex;
    constructor() {
        design();
    }
    /** [lld] Mark an owned field or binding if only some applications require an explicit end. */
    place(this: mut<Variation>, ends: EndPlan, group: uint32, slot: uint32, a: TypeId, b: TypeId): void {
        design();
    }
    /** [lld] Compare the substitutions at this position, including consuming end needs. */
    compareEnds(this: mut<Variation>, ends: EndPlan, group: uint32, slot: uint32, a: TypeId, b: TypeId): void {
        design();
    }
    /** [lld] Require an explicit end for mixed applications and elements consumed in ordered storage. */
    ordered(program: Program, ends: EndPlan, id: InstanceId, position: uint32): boolean {
        design();
    }
}
