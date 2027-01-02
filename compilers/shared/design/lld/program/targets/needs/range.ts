/** [lld]
 * Keep declared answers with this range. Every named type has an entry.
 * A receiver can have several alternatives, distinguished by the rest of
 * the substitution. Retain even an unused winner. Use the same traversal
 * that combines the effects to collect operator and implementation proofs.
 * A question about named alternatives includes them even for an unbounded
 * subject. Decide a closed comparison only when all needed terms are known.
 * Unknown tests, exclusions and negative tests remain distinct.
 * An End has one owned input, no loans or suspension. Index the question by the declared
 * subject including binder identity, independently of Copy, disposal, type tests and calls.
 * Classify failure and executor use independently. An unproved effect is possible. A finite
 * bound excludes an effect only when every admitted type excludes it. A conjunction can
 * use the guarantee of either bound. Read implementations from the declaration index.
 * In records skip loans. In a class bind the argument effects to their declaration slots
 * before visiting the owned fields. Join those fields and the class hook. Re-entering the
 * same class with the same argument effects contributes no new part. The first visit still
 * accounts for every sibling. No closed application or layout sample supplies this answer.
 * An explicit clone has one read input, an owned result and a synchronous
 * call convention. For a guaranteed implicit copy there is no effect.
 * Otherwise allow failure and executor use even if every selected call is
 * plain. Bind this contract independently of implicit copies and ends.
 * What the declarations admit for the subject of a need. Neither the calls of the program nor their
 * number enter. Read the bounds of the parameter, and for each bound the implementations in the program
 * and its libraries: used, unused, native and conditional ones.
 * An overload contract uses the open signature at its own lexical site.
 * Combine the effects of every winner in the checked scalar coverage.
 * Distinguish calls with the same bounds and different winners.
 * A target reads the kinds of types here and decides on which level its language covers them all.
 */
import { design } from "../../../design.js";
import type { Declaration, DeclarationId } from "../../../names/declarations/declaration.js";
import type { RequirementKey } from "../../../core/storage/key.js";
import type { IdList } from "../../../base/identity/list.js";

import type { ImplicitlyCopyable, borrow, mut, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { InterfaceType, PassingMode, TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { Needs } from "./sites.js";
import type { PrimitiveWitness } from "../../../types/domains/operators.js";
import type { Program, OverloadProof, MemberProof } from "../../rows/program.js";
import type { Need, NeedId } from "./need.js";

/** [lld] Read the interface of a bound, including the interface named by a claim. */
export function interfaceOf(program: Program, bound: TypeId): InterfaceType | null {
    design();
}

/** [lld] Resolve the declaration against the ordered members of that interface. A missing declaration is an error. */
export function memberPosition(program: Program, required: RequirementKey): uint32 {
    design();
}

export const effectNever: uint32 = 0;
export const effectAlways: uint32 = 1;
/** [lld] Implementations disagree, or the effect of one depends on a type argument. */
export const effectDiffers: uint32 = 2;

/** [lld]
 * The contract of a bound member for all implementations together. Modes, loans and retention come from
 * the declared signature, which every implementation has to satisfy. The three effects come from the ways
 * of each checked template and from the declared effects of native operations. Never read the demand or
 * an application: with one more call of an implementation the answer must stay the same.
 */
export class Contract {
    readonly receiver: PassingMode | null;
    readonly inputs: List<PassingMode>;
    readonly lendsReceiver: boolean;
    readonly keepsReceiver: boolean;
    readonly fails: uint32;
    readonly waits: uint32;
    readonly executor: uint32;
    constructor(receiver: PassingMode | null, inputs: owned<List<PassingMode>>, loans: Loans, effects: MemberEffects) {
        design();
    }
}

export class Loans implements ImplicitlyCopyable {
    readonly lends: boolean;
    readonly keeps: boolean;
    constructor(lends: boolean, keeps: boolean) {
        design();
    }
}

export class MemberEffects implements ImplicitlyCopyable {
    readonly fails: uint32;
    readonly waits: uint32;
    readonly executor: uint32;
    constructor(fails: uint32, waits: uint32, executor: uint32) {
        design();
    }
}

export class CallRange implements ImplicitlyCopyable {
    readonly expands: boolean;
    constructor(expands: boolean) {
        design();
    }
}

/** [lld] A declared method, a lexical winner, an intrinsic operation or the
 * result of a type test. Null means no single proof on this type alone.
 * Never use the absence of a selected body as a negative type test. */
export type DeclaredResult = OverloadProof | MemberProof | PrimitiveWitness | boolean | null;

/** [lld] The method that implements a request, with the receiver and applied interface
 * from the same checked clause. A finalizer has no interface. A clause without a source method has a null method. */
export class Provider implements ImplicitlyCopyable {
    readonly receiver: TypeId;
    readonly contract: TypeId | null;
    readonly method: DeclarationId | null;
    constructor(receiver: TypeId, contract: TypeId | null, method: DeclarationId | null) {
        design();
    }
}

export class DeclaredAnswer implements ImplicitlyCopyable {
    readonly term: TypeId;
    readonly result: DeclaredResult;
    constructor(term: TypeId, result: DeclaredResult) {
        design();
    }
}

/** [lld]
 * `bounds` are the declared bounds in source order. `types` has the admitted declarations as open
 * types: `Above`, `Box<T>`, `int32`. For a binary operator include structural class
 * declarations and every eligible scalar under its operand and result constraints.
 * Use the same primitive rule as overload resolution. Count primitive failures
 * by operation and domain. Transfer capability predicates filter these scalars
 * but alone do not establish a finite range. `every` is true without a bound that limits them, and `types` is
 * empty then. A parameter that stands twice in the subject stays one parameter.
 * `uniform` holds for a bounded, nonempty range if each admitted type answers each bound exactly once
 * under its own bounds alone. Unrestricted ranges and missing answers give no such proof.
 * `memberProved` concerns just the required member at its applied contract.
 * Include every declaration not ruled out by a closed mismatch. Require a nonempty
 * set of such answers, each with a declaration proof for this slot. A primitive,
 * standalone operator or missing proof cannot supply a bound method. Do not
 * identify a different application of the same member in the range cache.
 * `expands`: the term is an argument of a call that leads back to this definition with a larger term, as
 * N - 1 in f<N> that calls f<N - 1>. A language that expands every call it sees would not come to an end.
 */
export class Range {
    readonly bounds: IdList<TypeRow>;
    readonly answers: List<DeclaredAnswer>;
    readonly types: IdList<TypeRow>;
    readonly every: boolean;
    readonly uniform: boolean;
    readonly memberProved: boolean;
    readonly contract: Contract | null;
    readonly expands: boolean;
    constructor(
        bounds: owned<IdList<TypeRow>>,
        answers: owned<List<DeclaredAnswer>>,
        types: owned<IdList<TypeRow>>,
        every: boolean,
        uniform: boolean,
        memberProved: boolean,
        contract: owned<Contract | null>,
        call: CallRange,
    ) {
        design();
    }
}

/** [lld] One range for equal bounds, member and CallRange. Form it at the first question and keep it. */
/** [lld] A mixed disposal consumes one owned input without waiting.
 * Its executor requirement differs by supplier. Its contract must never
 * alias a type test or another need on the same subject. */
export class Ranges {
    /** [lld] Use declaration evidence published before either target selection or carrying.
     * No graph of symbolic effects or closed application ids passes the program boundary. */
    constructor(program: Program) {
        design();
    }
    /** [lld] Continue a declaration walk through a bound call. Follow the
     * corresponding member of each compatible implementation, including
     * conditional claims. The abstract member alone cannot complete a cycle. */
    follow(program: Program, required: RequirementKey, pending: mut<IdList<Declaration>>): void {
        design();
    }

    /** [lld] The identical range used to ask this need. Reject an unasked need. */
    /** [lld] Read the same declaration index as the admitted range. Include each
     * clause of the interface, whether called or not, in source order. The member
     * position belongs to that interface. Use its declared receiver and contract
     * in the implementing class's binders. Retain clauses without a method. */
    providers(program: Program, contract: DeclarationId, position: uint32): List<Provider> {
        design();
    }

    get(id: NeedId): borrow<Range, this> {
        design();
    }
    at(
        this: mut<Ranges>,
        program: Program,
        needs: Needs,
        id: NeedId,
        need: Need,
        call: CallRange,
    ): borrow<Range, this> {
        design();
    }
}
