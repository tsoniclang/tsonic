/** [lld]
 * On resumption reuse a previously delayed range by its original root. Its operands are requested once.
 * Retain completed annotation decisions while waiting for another closed calculation in the same header.
 * An explicit call argument uses condition syntax when every callable
 * with that argument position asks for a condition. Do not select an
 * overload or reinterpret ordinary value type arguments during this pass.
 * Reject a void receiver marker on a class method at its receiver name with SIG07.
 * Data and work: Form one prepared annotation in its written context, before publication or on a delayed body request
 * Use one bottom-up traversal for all requested kinds. A condition position changes
 * how the current term is formed, never the meaning of an ordinary argument inside
 * it. A standalone predicate alias has condition kind. Preserve callable and
 * interface thread qualifications in value positions.
 * The type input of has is a condition. The type input of is keeps its
 * pattern role. Bind each before forming the written argument.
 * Reserve a conditional alias before reading the results of any alias.
 * Bind each capture once per pattern, after the owner's ordinary and hidden
 * inputs. A nested choice gets its own head over the enclosing parameters and
 * visible captures. Register the false spine in written order. Name and form
 * both arms before demanding either. Do not store a branch answer as evidence
 * at the declaration or on a sibling.
 * Exclude the static requirement marker from the value-parameter
 * range. Keep the implementing self as the owner of its signature.
 * Excludes: Resolving the value of a local
 */

import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import { WrittenRange, Requests } from "./requests.js";
import { type TypeList } from "../../types/rows/type-rows.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Types } from "../../types/formation/formation.js";
import { Kinds } from "../inputs/kinds.js";
import { Substitutions } from "../../types/relations/substitution.js";
import { Annotations } from "../inputs/type-syntax.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { ArrowInputs } from "./computed.js";

export function reserveAlias(
    bindings: Bindings,
    owner: DeclarationId,
    types: mut<Types>,
    annotations: mut<Annotations>,
): void {
    design();
}

export class Ranges {
    private annotations: mut<Annotations, annotations>;
    private substitutions: mut<Substitutions, substitutions>;
    private kinds: mut<Kinds, kinds>;
    private items: mut<TypeList, items>;
    private requests: mut<Requests, requests>;

    constructor(
        annotations: mut<Annotations>,
        substitutions: mut<Substitutions>,
        kinds: mut<Kinds>,
        items: mut<TypeList>,
        requests: mut<Requests>,
    ) {
        design();
    }

    form(
        this: mut<Ranges>,
        bindings: Bindings,
        types: mut<Types>,
        written: WrittenRange,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    resolveRange(
        this: mut<Ranges>,
        bindings: Bindings,
        types: mut<Types>,
        written: WrittenRange,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    arrowTypes(
        this: mut<Ranges>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        arrow: ArrowInputs,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    /** [lld] Authorize a direct ast annotation on its named constant before resolving its written range. */
    bodyAnnotations(
        this: mut<Ranges>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        body: WrittenRange,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    written(
        this: mut<Ranges>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
