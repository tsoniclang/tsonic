/** [lld]
 * Map a forwarded argument by its open slot, taking a fixed value from the selected call target. The representative of the called family need not have that value.
 * Owns: The connections from selected static requirements to Rust trait witnesses and routine bounds.
 * Group methods of one interface only when the same closed receiver and type argument combinations
 * implement them. A routine keeps the bounds used by its own body and by the generic routines it calls,
 * under the original open call substitution. Follow recursive calls to a fixed point.
 * Excludes: Interface selection, method lookup on source types, and selecting a different concrete body.
 */
import { design } from "../../design.js";
import type { InstanceId, RequirementKey } from "@core/storage/key";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
import type { TypeId, Variable } from "@types/rows/type-rows";
import type { Definitions, Representatives } from "@program/targets/definitions";
import type { PairIndex } from "@base/identity/pair-index";

/** [lld] Receiver type arguments precede routine arguments, whether or not the selected group varies at that position. */
export function slotOf(program: Program, id: InstanceId, shape: Variable): uint32 {
    design();
}

/** [lld] Identify requirements expressible as a static bound before finalizing the group. */
export function staticCall(program: Program, requirement: RequirementKey): boolean {
    design();
}

export class Term implements ImplicitlyCopyable {
    readonly slot: uint32 | null;
    readonly type: TypeId;
    constructor(slot: uint32 | null, type: TypeId) {
        design();
    }
}

export class Witness implements ImplicitlyCopyable {
    readonly requirement: RequirementKey;
    readonly target: InstanceId;
    readonly receiver: TypeId;
    readonly first: uint32;
    constructor(requirement: RequirementKey, target: InstanceId, receiver: TypeId, first: uint32) {
        design();
    }
}

export class Bound implements ImplicitlyCopyable {
    readonly routine: InstanceId;
    readonly slot: uint32;
    readonly witness: uint32;
    readonly first: uint32;
    constructor(routine: InstanceId, slot: uint32, witness: uint32, first: uint32) {
        design();
    }
}

export class Bounds {
    readonly witnesses: List<Witness>;
    readonly arguments: List<Term>;
    readonly clauses: List<Bound>;
    constructor(
        program: Program,
        selection: Selection,
        source: Definitions,
        groups: Representatives,
        positions: PairIndex,
    ) {
        design();
    }
    /** [lld] A member needs a result if any selected implementation can fail. */
    fails(key: RequirementKey): boolean {
        design();
    }
    /** [lld] The index of the first witness of the static trait that includes this member. */
    group(index: uint32): uint32 {
        design();
    }
    /** [lld] Compare the entire selected implementation, including its interface arguments. */
    same(left: uint32, right: uint32): boolean {
        design();
    }
}
