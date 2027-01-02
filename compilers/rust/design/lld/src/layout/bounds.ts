import type { NeedId, Site } from "@program/targets/needs/need";
import type { Requirements } from "@program/targets/needs/carry";
/** [lld]
 * Owns Rust predicates for requirements and the concrete implementations supplied on closed edges.
 * For a member, project the receiver and each argument of its declared bound structurally. Include closed, repeated,
 * composed and method-local arguments. Preserve the scope of the method and of the owner. Check candidate implementations
 * for overlap before accepting a bound. Equal names from different traits can use qualified syntax.
 * For a value call retain the selected callable convention and captures. For an external call use the admitted link.
 * Compare operands and result with the exact native trait, including conversions, NaN, overflow and the selected checks.
 * A source number can be a const argument. A computed array extent must be legal in a Rust type. TypeId is no numeric supplier.
 * Map a checked copy to the required Copy or Clone operation. A mention, loan or move alone never requests a clone.
 * Use ordinary destruction only where it implements the selected step. Check a direct local trait on a foreign type
 * before an additional witness. Keep distinct steps on the same type. An explicit step on a container keeps the outer
 * walk and consumes only the elements it owns. Preserve failure, hook receiver, executor and queue at each step.
 * Build clauses from the final ordered requirements. Intern equal native predicates on the same subject, preserving
 * the supply for every occurrence. Only shared transports them through calls. Never infer a missing bound from a use.
 * Excludes source member lookup, computing another partition or selecting an alternative body.
 */
import { design } from "../../design.js";
import type { InstanceId, RequirementKey } from "@core/storage/key";
import type { Selection } from "@program/targets/publication/select";
import type { ImplicitlyCopyable, mut, uint32, borrow } from "@platform/core";
import type { List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { EndPlan } from "./ends.js";
import type { IdList } from "@base/identity/list";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Definitions } from "@program/targets/definitions";
import type { PairIndex } from "@base/identity/pair-index";

export class Term implements ImplicitlyCopyable {
    readonly slot: uint32 | null;
    readonly type: TypeId;
    readonly first: uint32;
    readonly count: uint32;
    readonly varies: boolean;
    constructor(slot: uint32 | null, type: TypeId, first: uint32, count: uint32, varies: boolean) {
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

/** [lld] Native types and source positions needed by the Rust answer. Shared owns the edge substitutions. */
export class NativeRequirements {
    readonly types: borrow<IdList<TypeRow>, types>;
    readonly source: borrow<Definitions, source>;
    constructor(program: Program, selected: Selection, source: Definitions, types: IdList<TypeRow>) {
        design();
    }
}

export class SelectedFunction implements ImplicitlyCopyable {
    readonly group: uint32;
    readonly target: InstanceId;
    readonly receiver: TypeId;
    constructor(group: uint32, target: InstanceId, receiver: TypeId) {
        design();
    }
}

export class Bound implements ImplicitlyCopyable {
    readonly routine: InstanceId;
    readonly subject: Term;
    readonly witness: uint32 | SelectedFunction;
    readonly first: uint32;
    constructor(routine: InstanceId, subject: Term, witness: uint32 | SelectedFunction, first: uint32) {
        design();
    }
}

/** [lld] Differences between a selected representative and its family, by parameter and by stored position. */
export class Variation {
    varying: PairIndex;
    cloning: PairIndex;
    explicit: PairIndex;
    places: PairIndex;
    constructor() {
        design();
    }
    /** [lld] Mark an owned field or binding if only some applications require an explicit end. */
    place(this: mut<Variation>, ends: EndPlan, group: uint32, slot: uint32, a: TypeId, b: TypeId): void {
        design();
    }
    /** [lld] Compare the substitutions at this position, including clone and consuming end needs. */
    compare(this: mut<Variation>, ends: EndPlan, group: uint32, slot: uint32, a: TypeId, b: TypeId): void {
        design();
    }
    /** [lld] Require an explicit end for mixed applications and elements consumed in ordered storage. */
    ordered(program: Program, ends: EndPlan, id: InstanceId, position: uint32): boolean {
        design();
    }
}

export class Bounds {
    readonly witnesses: List<Witness>;
    readonly foreign: PairIndex;
    readonly links: PairIndex;
    readonly chosen: List<SelectedFunction>;
    readonly arguments: List<Term>;
    readonly clauses: List<Bound>;
    constructor(
        program: Program,
        ends: EndPlan,
        rules: NativeRequirements,
        requirements: Requirements,
        positions: Variation,
    ) {
        design();
    }
    /** [lld] The supplied operation for this site of the published definition, if any. */
    choice(need: NeedId, site: Site): SelectedFunction | null {
        design();
    }

    /** [lld] Does this application supply an additional ordinary or fallible end to a retained operation? */
    suppliesEnd(type: TypeId, owner: TypeId, fails: boolean): boolean {
        design();
    }

    /** [lld] Whether the selected layout has no explicit end at any application. */
    plainLayout(owner: TypeId): boolean {
        design();
    }

    /** [lld] Whether this requirement has an approved supplied witness at this position. */
    witnessed(id: InstanceId, position: uint32, operation: uint32): boolean {
        design();
    }

    /** [lld] The selected type requiring this operation, directly or through a called definition. */
    requiredEnd(id: InstanceId, position: uint32, operation: uint32): TypeId | null {
        design();
    }

    /** [lld] Group static traits required of the same substituted subject on the same routine. */
    sameSubject(left: uint32, right: uint32): boolean {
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
