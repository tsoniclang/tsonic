/** [lld]
 * Represent both sides of a predicate as trees of closed types, varying positions and applications. Substitute recursively through selected calls. Compare structurally before adding a clause to the work list.
 * Build each selected witness and its input convention. The shared representatives own member and invocation failure.
 * Map a forwarded argument by its open slot, taking a fixed value from the selected call target. The representative of the called family need not have that value.
 * Owns: The connections from selected static requirements to Rust trait witnesses and routine bounds.
 * Group methods of one interface only when the same closed receiver and type argument combinations
 * implement them. A routine keeps the bounds used by its own body and by the generic routines it calls,
 * under the original open call substitution. Follow recursive calls to a fixed point.
 * Infer release demand from owned ends at selected operations. Transport each required position
 * through its call's open substitution on the same forwarding edges as static requirements.
 * Stop at a fixed point, including recursive groups. A borrow or a mention alone needs no bound.
 * Finish at fixed variables and all other leaves. Only applications have arguments and only unions have members.
 * An explicit storage end consumes the element of its block. Include that open operand even without a local end.
 * A method parameter named directly in the written receiver is already bound by the class argument at that position. Use this equality in substitution and forwarding.
 * Excludes: Interface selection, method lookup on source types, and selecting a different concrete body.
 * After the propagation of end requirements, instantiate each varying required position at all
 * selected calls. A local type lacking the requested operation can use ordinary drop only for
 * native destruction. A total explicit operation forwards to that operation for a joined result.
 * A family with only native destruction can share the implementation over the whole layout.
 * Distinguish a native use site from a type with only Drop. A selected consuming end
 * already supplies its trait. Never substitute native destruction for a missing explicit end.
 * A forwarding call of a parameter carries its callee's actual selected end, even when
 * the caller's own witness needs no end. Keep separate operations at the same position.
 * End demand traverses only owned record fields. Neither a read nor a mutable loan owns the parameter.
 * Resolve the positions and receiver aliases of the selected routine through shared Subject. Take a closed argument from that same subject.
 * For each varying slot supply the direct and forwarded operations for all applications, including
 * the representative. Option delegates to its present argument. Request the implementation there.
 * When a read record escapes directly or under absence, a scalar copy cannot be substituted by an
 * address. Fix that operand in the producing method. Leave other record fields and the struct open.
 * Choose each demanded end once, including an ordered native element or a mixed end at the
 * representative. Carry the actual operation through calls and use the same table for bounds and implementations.
 * A native end already provides Release. Native Drop writes it alongside Drop.
 * Ask for an adapter only when the selected operation is stronger.
 * Use one Dependence for refinement and bounds. A shared chosen function requested by an open caller uses a static predicate on its actual argument. Intern implementations by declaration and native convention. Forward the subject through the same clause queue as an interface bound.
 * Delegate through each runtime Option, Vec or array to the innermost element.
 * An adapter for an entirely native family covers the layout including Drop implementations.
 * If shared separates two bodies at a callback supplier, the Rust call must name a
 * method available on that receiver. Compare the applications at this split and mark
 * their differing parameters before closing dependencies through the caller graph.
 * Record the exact foreign application and its operation once. Keep the leaf separate for local container delegation.
 * Propagate each independent operation witness through the selected group and hooks until no bound changes.
 * Consult every selected application of a demanded slot. If an actual is foreign or its layout carries a witness,
 * bind the corresponding operation on the routine group even when its representative is an ordinary local owner.
 */
import { design } from "../../design.js";
import type { InstanceId, RequirementKey } from "@core/storage/key";
import type { Selection } from "@program/targets/publication/select";
import type { ImplicitlyCopyable, mut, uint32, borrow } from "@platform/core";
import type { List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { EndPlan } from "./ends.js";
import type { Dependence } from "@program/targets/parameters/dependence";
import type { IdList } from "@base/identity/list";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Definitions, Representatives } from "@program/targets/definitions";
import type { PairIndex } from "@base/identity/pair-index";

/** [lld] Refine one access convention only by the marked positions and selected actuals. */
export function nativeConvention(
    program: Program,
    selected: Selection,
    needs: Dependence,
    keys: mut<PairIndex>,
    id: InstanceId,
): uint32 {
    design();
}

/** [lld] Identify requirements expressible as a static bound before finalizing the group. */
export function staticCall(program: Program, requirement: RequirementKey): boolean {
    design();
}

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

/** [lld] Mark only the exact arguments needed by selected native operations. Forward marks through declared substitutions. */
export class NativeRequirements {
    readonly types: borrow<IdList<TypeRow>, types>;
    readonly source: borrow<Definitions, source>;
    readonly needs: Dependence;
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
        groups: Representatives,
        positions: Variation,
    ) {
        design();
    }
    /** [lld] The selected operation on an open parameter, if any. */
    choice(target: InstanceId): SelectedFunction | null {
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

    /** [lld] Whether one of the applications of this operation needs a local witness. */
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
