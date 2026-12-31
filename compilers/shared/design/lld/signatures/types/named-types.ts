/** [lld]
 * Retain each successful written generic union application with the exact
 * completed arguments. An omitted alias supplies no name. Do not infer source arguments from a closed union.
 * Require every pattern position even if a parameter has a default. Defer omitted ordinary arguments to completion.
 * In a value position reject an interface requiring static dispatch with SIG05.
 * Data and work: Constructor arguments, built-in and declared type applications from a resolved head
 * Excludes: scheduling annotation ranges
 * Normalize a pure forwarder only if all and only its own entries pass in order without stronger
 * restrictions, re-arrangement, default change or capture. Preserve fixed arguments and distinct
 * holes. Use declaration identity for every other head. Do not assume a general alias is injective.
 * For a named scalar use the same read-only boolean call selection as
 * for a parameter check. The unnamed argument is typed as the base, never
 * as a literal. Require static terms for the remaining inputs. Diagnose a
 * required TypeAst here since a description cannot reach a running call.
 * Form a Refinement. Forwarding aliases return the same id. Preserve any
 * checks on the alias parameters separately from this pattern.
 */

import { design } from "../../design.js";
import { type TypeId, type TypeList } from "../../types/rows/type-rows.js";
import type { DeclaredType } from "../../names/declarations/symbol.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Span } from "../../source/span.js";
import { type mut } from "../../platform/core.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Types } from "../../types/formation/formation.js";
import { Kinds } from "../inputs/kinds.js";
import { Substitutions } from "../../types/relations/substitution.js";
import { Annotations } from "../inputs/type-syntax.js";

// Both written applications and calls use this path. Null supplies the whole
// head, including defaulted slots. A partial has one entry per explicit hole.
export class ConstructorHead {
    constructor(syntax: Syntax, source: DeclaredType, template: TypeId) {
        design();
    }

    abstract(
        types: mut<Types>,
        substitutions: mut<Substitutions>,
        argumentsList: TypeList | null,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null {
        design();
    }
}

export class NamedTypes {
    constructor(
        bindings: Bindings,
        annotations: Annotations,
        kinds: Kinds,
        substitutions: mut<Substitutions>,
        items: mut<TypeList>,
    ) {
        design();
    }

    named(
        this: mut<NamedTypes>,
        node: NodeId,
        types: mut<Types>,
        directInput: boolean,
        reports: mut<Reports>,
    ): TypeId | null {
        design();
    }
}
