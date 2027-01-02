import type { WitnessReceiver } from "./questions.js";
import type { ReadHeads } from "./union.js";
import type { WrittenDefinitions } from "@program/targets/needs/supply";
import type { Operate, NeedId, Parameter } from "@program/targets/needs/need";
import type { Requirements } from "@program/targets/needs/carry";
/** [lld]
 * Keep the index of every member requirement in the written definition even
 * when several member calls impose the same predicate. A predicate collects
 * just the methods that the definition calls on that subject and those arguments.
 * A temporary nominal owner uses its class arguments in Rust storage too.
 * Consider it even if the source did not give the new instance a name.
 * Retain the projected children and the physical head at each depth.
 * Look up a nominal application with the current substitution of its children.
 * Structural families take their layout from the published type group.
 * A physical head gives the name only, never the binder positions.
 * Project the subject of each carried identity, conditional disposal and record end
 * at its owning routine, in the same term arena and with the same substitution as
 * member arguments. Identify the use by group and position in the written requirements.
 * A marker on one end of a method cannot attach to another position just because the closed type or receiver is the same.
 * For the same published End on a formal, all supplying slots project the same marker. Use the shared need identity, never a target call traversal.
 * Project a route only when the supplied subject, after peeling delegating carriers, needs a foreign implementation for that operation.
 * Use a foreign route only for the selected operation. An implementation of TryRelease through a local marker does not imply a Release marker or a second trait.
 * Use the same registered rule for mixed reads in a routine and in its owner. A member never introduces a second binder for a position already on the enclosing type. Collect implementations of projected read views only after choosing the form.
 * Compare actual arguments only to plan release. Variation in storage is a distinct relation on layouts. Quantification of routines comes from declared binders, including those with a single supplied type.
 * An atomic word already requires a sized scalar. The result and the non-temporary bindings
 * determine storage obligations. A returned reference or record of references does not by
 * itself require a second type. Ignore synthetic observations of the same parameter.
 * Classify each bare read by the declaration of its parameter. A read without storage uses
 * the binder itself, possibly unsized. Storage includes the receiver, composed terms and owned
 * copies. Keep one representation for a scalar range excluding text. Use an associated view
 * on a finite scalar domain with text and a distinct read parameter only on an open mixed domain.
 * Read the member numbers and ordered answer positions from shared. Map every original
 * NeedId to its member's first Rust witness, including requests forwarded through other bodies.
 * The original site still determines the call's effects. Combine compatible trait declarations
 * only after resolving the complete receiver and trait arguments.
 * A static witness records the declared interface or the checked lexical scalar overload and its supplied function. Key an overload by the originating need throughout propagation. Keep distinct lexical selections apart even when the first closed answer agrees.
 * For a lexical operation the first distinct scalar selector supplies Self and the others supply ordered trait arguments. Project each through the shared remapping of the checked signature. Compare the full selector tuple before checking coherence.
 * A fieldOnly copy or end belongs to the conditional implementation. Demand a routine bound only
 * for an actual use. A read of a generic container alone does not call the end of its payload.
 * Join total and fallible applications before selecting witnesses for a parameter. Within one
 * calling convention a fallible end accepts a total supplier through the success adapter. Do
 * not require a total implementation of a genuinely fallible end. The executor is independent.
 * Derive Scalar from native word shapes and operations, and FetchAdd only from integer addition. Use the projected element of each requirement, including forwarded uses.
 * Obtain scalar membership from the declared range. A possible string rules out a Rust Copy bound.
 * Owns Rust predicates for requirements and the concrete implementations supplied on closed edges.
 * For a member, project the receiver and each argument of its declared bound structurally. Include closed, repeated,
 * composed and method-local arguments. Preserve the scope of the method and of the owner. Check candidate implementations
 * for overlap before accepting a bound. Equal names from different traits can use qualified syntax.
 * For a value call retain the selected callable convention and captures. For an external call use the admitted link.
 * Compare operands and result with the exact native trait, including conversions, NaN, overflow and the selected checks.
 * A source number can be a const argument. A computed array extent must be legal in a Rust type. TypeId is no numeric supplier.
 * Select bounds from the substituted Copy and Operate requirements in the written head, including
 * forwarded requirements. Use Copy for a known scalar range excluding strings. General copying
 * uses Clone, which is also available on Copy types. Never turn a move or a loan into a clone.
 * Use ordinary destruction only where it implements the selected step. Check a direct local trait on a foreign type
 * before the marker on a foreign trait. Select this marker on the original subject. Keep distinct steps on the same type. An explicit step on a container keeps the outer
 * walk and consumes only the elements it owns. Preserve failure, hook receiver, executor and queue at each step.
 * Build clauses from the final ordered requirements. Intern equal native predicates on the same subject, preserving
 * the supply for every occurrence. Only shared transports them through calls. Never infer a missing bound from a use.
 * Excludes source member lookup, computing another partition or selecting an alternative body.
 */
import { design } from "../../design.js";
import type { InstanceId, OverloadKey, RequirementKey } from "@core/storage/key";
import type { ImplicitlyCopyable, uint32, borrow } from "@platform/core";
import type { List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { EndPlan, Variation } from "./ends.js";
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

/** [lld] Name the need for its declared effects and keep its implementation separate from its closed receiver. */
export class Witness implements ImplicitlyCopyable {
    readonly need: NeedId;
    readonly requirement: RequirementKey | OverloadKey;
    readonly target: InstanceId;
    readonly receiver: TypeId;
    readonly family: uint32 | null;
    readonly first: uint32;
    constructor(
        need: NeedId,
        requirement: RequirementKey | OverloadKey,
        target: InstanceId,
        source: WitnessReceiver,
        first: uint32,
    ) {
        design();
    }

    /** [lld] Count trait arguments other than Self. */
    parameters(program: Program): uint32 {
        design();
    }
}

/** [lld] Native types and source positions needed by the Rust answer. Shared owns the edge substitutions. */
export class NativeRequirements {
    readonly written: borrow<WrittenDefinitions, written>;
    readonly types: borrow<IdList<TypeRow>, types>;
    readonly source: borrow<Definitions, source>;
    readonly mixed: Parameter;
    readonly fieldReads: borrow<ReadHeads, fieldReads>;
    constructor(
        source: Definitions,
        types: IdList<TypeRow>,
        written: WrittenDefinitions,
        mixed: Parameter,
        fieldReads: ReadHeads,
    ) {
        design();
    }
}

/** [lld] The scalar subject and second term after substitution into the caller.
 * A conversion always reads the first term and produces the second, even
 * when its need belongs to the destination. A literal has no operation.
 * Keep fixed operands as well as varying ones. Only a varying predicate
 * belongs on the Rust declaration. */
export class ScalarBound implements ImplicitlyCopyable {
    readonly routine: InstanceId;
    readonly left: Term;
    readonly right: Term | null;
    readonly operation: Operate | null;

    constructor(routine: InstanceId, left: Term, right: Term | null, operation: Operate | null) {
        design();
    }
}

export class Bound implements ImplicitlyCopyable {
    readonly routine: InstanceId;
    readonly subject: Term;
    readonly witness: uint32;
    readonly first: uint32;
    readonly position: uint32;
    constructor(routine: InstanceId, subject: Term, witness: uint32, first: uint32, position: uint32) {
        design();
    }
}

export class Bounds {
    /** [lld] Concrete implementations of an associated projection. Never used to choose a head. */
    readonly readOwners: PairIndex;
    /** [lld] The source parameter itself can be unsized. */
    unsized(id: InstanceId, position: uint32): boolean {
        design();
    }
    /** [lld] This parameter owns a finite declared read projection. */
    projectsRead(id: InstanceId, position: uint32): boolean {
        design();
    }
    /** [lld] An open owner also needs an independent read parameter under rule 62. */
    addsRead(id: InstanceId, position: uint32): boolean {
        design();
    }

    readonly witnesses: List<Witness>;
    readonly foreign: PairIndex;
    /** [lld] Exact supplied leaves requiring the default marker under the same projected operation. */
    readonly nativeRoutes: PairIndex;
    readonly links: PairIndex;
    /** [lld] The starting index in arguments for each evaluation tuple of a routine.
     * Project shared subjects with the same binders and remapping as ordinary predicates.
     * Keep the site and the tuple order in shared. */
    readonly operands: PairIndex;
    readonly evaluations: PairIndex;
    readonly arguments: List<Term>;
    readonly clauses: List<Bound>;
    readonly memberClauses: PairIndex;
    readonly called: PairIndex;
    readonly scalars: List<ScalarBound>;
    constructor(
        program: Program,
        ends: EndPlan,
        rules: NativeRequirements,
        requirements: Requirements,
        positions: Variation,
    ) {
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

    /** [lld] Whether this position uses a native projection on the original Rust binder. */
    routed(id: InstanceId, position: uint32, operation: uint32): boolean {
        design();
    }

    /** [lld] Native representation required by a stored word. */
    cellBound(owner: TypeId, position: uint32): string | null {
        design();
    }
    /** [lld] Strongest word operation in this written head, including forwarded calls. */
    wordBound(id: InstanceId, position: uint32): string | null {
        design();
    }
    /** [lld] Bound on the binder for this copy. Null for positions with no copy duty. */
    copyBound(id: InstanceId, position: uint32): string | null {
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
    /** [lld] Look up the selected trait at a lexical operation to qualify its associated function. */
    operation(need: NeedId): uint32 {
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
