/** [lld]
 * A located, newly closed free call supplies its own ordered actuals as
 * its evaluation environment. Never select its declaration a second time.
 * Data and work: Bind, expand, specialize and rename domains with an explicit work list
 * Keep a reserved equation head opaque. Project its actuals in the same
 * walk as all applications. Applying a partial constructor always rebuilds
 * its template, even for an alias that declares equations.
 * A missing input follows the same equality projection in a call and in
 * a written application. A conjunction may determine its subject. All
 * alternatives must determine the same subject. Preserve the written
 * prefix and fill the remaining positions by dependency, including
 * forward references. An unresolved cycle supplies no value. Only
 * top-level parameters participate, never nested entry labels. Check
 * the completed arguments against every original obligation afterwards.
 * Excludes: reranking a selected function
 * Substitute constructor entries, captured outer arguments, selected actuals, ordered operands and
 * predicates with the same binder-aware walk. Substitute only free occurrences. Preserve Equal versus
 * Claim. Rebuild terms through Types. Apply a known constructor by filling retained holes in order.
 * A declaration substitution descends even into constructors of that declaration. Filling a
 * constructor replaces only entries at the current depth and lowers deeper references by one.
 * Under nested binders, raise free entry references in inserted terms by the number crossed.
 * Reuse the same work list. Memoize by operation, environment or actuals, depth and term.
 * An unanswered computation and its enclosing images remain local to this walk.
 * When a signature exposes an immutable definition, its first closed
 * projection can suspend the consumer on the same prerequisite as an
 * associated read. Pass the supplying owner and its application to the
 * driver. Preserve the open term while any input is undecided.
 * A later substitution observes the answer once it has been supplied.
 * Hold a conditional or open application for the proof layer. Do not run the evaluator here.
 * For a Refinement project the selection and each fixed term under the
 * same environment. Retain every base position. Re-intern after fitting
 * and normalizing closed inputs. A pattern, even a closed one, has no
 * value to test. Never ask for its predicate during substitution.
 * Project the subject of a BaseProjection first. Normalize with
 * Types.baseOf so no closed operation, description or layout retains
 * the open projection. Preserve a BaseSet as a condition.
 */

import type { PairIndex } from "../../base/identity/pair-index.js";
import { design } from "../../design.js";
import { type TypeId, type TypeList } from "../rows/type-rows.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type Environment } from "../rows/environments.js";
import type { Types } from "../formation/formation.js";
import { type SubstitutionMark, type ValuePosition, type ValueRequirements } from "./requirements.js";

export class Omitted implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly count: uint32;
    readonly required: uint32;
    readonly declared: Span;

    constructor(owner: DeclarationId, count: uint32, required: uint32, declared: Span) {
        design();
    }
}

export function determined(types: Types, predicate: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
    design();
}

export class Renaming implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly representative: DeclarationId;
    readonly arity: uint32;

    constructor(owner: DeclarationId, representative: DeclarationId, arity: uint32) {
        design();
    }
}

export class Implementation implements ImplicitlyCopyable {
    readonly contract: TypeId;
    readonly receiver: TypeId;

    constructor(contract: TypeId, receiver: TypeId) {
        design();
    }
}

export function sameHead(types: Types, pattern: TypeId, actual: TypeId): boolean {
    design();
}

export function assembledType(
    types: mut<Types>,
    type: TypeId,
    items: TypeList,
    reports: mut<Reports>,
    site: Span,
): TypeId | null {
    design();
}

// [lld] Rebuild a term from the known images of its children. Substitution
// [lld] and ordered reduction share one reconstruction, including callable
// [lld] origins, contracts, static operations and the selected receiver.
// [lld] Each traversal owns its cache and its choice of which children to visit.
export class Images {
    constructor(cache: PairIndex, items: mut<TypeList>) {
        design();
    }

    rebuild(
        this: mut<Images>,
        types: mut<Types>,
        type: TypeId,
        scope: uint32,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        design();
    }
}

export class Substitutions {
    constructor(obligations: owned<ValueRequirements | null>) {
        design();
    }

    requirement(owner: DeclarationId, slot: uint32): ValuePosition | null {
        design();
    }

    requirements(this: mut<Substitutions>): mut<ValueRequirements> {
        design();
    }

    mark(this: mut<Substitutions>): SubstitutionMark {
        design();
    }

    rewind(this: mut<Substitutions>, mark: SubstitutionMark): void {
        design();
    }

    member(
        this: mut<Substitutions>,
        types: mut<Types>,
        receiver: TypeId,
        template: TypeId,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        design();
    }

    receiver(
        this: mut<Substitutions>,
        types: mut<Types>,
        receiver: TypeId,
        reports: mut<Reports>,
        site: Span,
    ): Environment | null {
        design();
    }

    renamedDomain(
        this: mut<Substitutions>,
        types: mut<Types>,
        rename: Renaming,
        signature: TypeId,
        reports: mut<Reports>,
        site: Span,
    ): uint32 | null {
        design();
    }

    implementation(
        this: mut<Substitutions>,
        types: mut<Types>,
        match: Implementation,
        argumentsList: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): Environment | null {
        design();
    }

    answers(
        this: mut<Substitutions>,
        types: mut<Types>,
        owner: DeclarationId,
        actuals: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): Environment | null {
        design();
    }

    bind(
        this: mut<Substitutions>,
        types: mut<Types>,
        owner: DeclarationId,
        actuals: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): Environment | null {
        design();
    }

    complete(
        this: mut<Substitutions>,
        types: mut<Types>,
        inputs: Omitted,
        actuals: mut<TypeList>,
        reports: mut<Reports>,
        site: Span,
    ): boolean {
        design();
    }

    /** [lld] Direct and indirect constructor applications use the same work list.
     * Register the result of a successful opening with Types on either path,
     * including a cached result. Keep temporary images of pending calculations
     * or unprojected result origins local to the walk, as for every other image.
     * Crossing a binder to lift a term is not an opening. */
    apply(
        this: mut<Substitutions>,
        types: mut<Types>,
        constructor: TypeId,
        actuals: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        design();
    }

    // [lld] Normalize interface defaults relative to the subject of a bound or test.
    relative(
        this: mut<Substitutions>,
        types: mut<Types>,
        formal: TypeId,
        predicate: TypeId,
        site: Span,
        reports: mut<Reports>,
    ): TypeId | null {
        design();
    }

    project(
        this: mut<Substitutions>,
        types: mut<Types>,
        environment: Environment,
        template: TypeId,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        design();
    }
}
