/** [lld]
 * An unadorned type name supplies an application only when defaults fill all
 * positions and no constructor was requested. Keep the obligations of a constructor
 * with its consumer, including when every entry has a default.
 * A kind declaration must be the whole bound. Reject a kind inside
 * a conjunction or disjunction at the kind itself and do not turn
 * its contents into separate value or capability requirements.
 * A pending static domain is still a kind declaration. Do not interpret it as an equality.
 * Intern a parameter sequence using its distinct input domains, exact static types and nested
 * constructor shapes. The result domain distinguishes constructors with identical entries.
 * Owns: checking the expected kind of each syntactic argument.
 * Reserve all binders before reading dependent constraints. A bare type parameter
 * in a condition gives equality even if its eventual value is an interface type.
 * A predicate parameter is applied to the subject. Preserve the kind through
 * forwarding aliases. Use TypeBounds.domain for nested entries and their result.
 * Lower typefn<N> to N unrestricted binders. Labels have lexical identities.
 * Bind each explicit hole to a fresh entry of the nearest application in order.
 * Retain fixed actuals and obligations depending on holes. Do not fill an explicit
 * hole with a default. A supplied naked head offers all its declared positions.
 * Use Annotations for a labelled entry's parameter, never its ordinal in a nested tuple.
 * Anonymous numeric entries follow the explicit entries of the declaration. Distinguish a
 * constructor's parameter kinds and result kind in the overload shape, independently of labels.
 * Record the roles of every supplied argument that has a formal,
 * including a short prefix. Completion determines whether it suffices.
 * An invalid argument syntax already has a kind diagnostic. Do not
 * queue its application for a second domain check.
 * Excludes: deriving conformance, ranking overloads and committing trial substitutions
 * Before declaring assumptions, separate required where calls in a
 * parameter's top-level conjunction, preserving parameter and source order.
 * Descend through grouped intersections. Keep alternatives intact and
 * reject a check within one. Resolve the static domain among the remaining
 * conjuncts before binding names in a check, independently of its order.
 * Classify the parameter from the remaining bound, defaulting to a type.
 * Do this before treating an intersection as a conjunction of proofs.
 * Reserve its own binder as well as the enclosing binders. Resolve the
 * head in the ordinary function namespace. Keep the argument nodes with
 * their lexical roles. A misplaced check is a kind error at the marker.
 */

import type { Omitted } from "../../types/relations/substitution.js";
import type { Annotations } from "./type-syntax.js";
import type { Assumption, Domain } from "../../types/formation/bounds.js";
import { design } from "../../design.js";
import { type TypeId, Variable } from "../../types/rows/type-rows.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { StaticInput } from "../../names/declarations/symbol.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type List } from "../../platform/list.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Types } from "../../types/formation/formation.js";

// [lld] Collect the unconditional premises of a binder, including a constructor entry.
// [lld] Decompose conjunctions only. Keep each written site, or the alias use for
// [lld] predicates exposed by expansion. Equal predicates count once under TypeBounds.
export function declareBound(
    syntax: Syntax,
    types: Types,
    facts: mut<List<Assumption>>,
    fact: Assumption,
    reports: mut<Reports>,
): boolean {
    design();
}

// [lld] Constrain only a binary requirement's declared result formal to be loanless.
export function binaryResult(bindings: Bindings, id: DeclarationId, types: mut<Types>): void {
    design();
}

export function omissions(syntax: Syntax, owner: DeclarationId): Omitted {
    design();
}

export class ConstructorUse implements ImplicitlyCopyable {
    readonly target: NodeId;
    readonly binder: NodeId;
    readonly parameter: Variable;

    constructor(target: NodeId, binder: NodeId, parameter: Variable) {
        design();
    }
}

export class Application implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly target: NodeId;

    constructor(owner: DeclarationId, target: NodeId, slot: uint32 | null) {
        design();
    }

    use(): boolean {
        design();
    }
    first(): uint32 {
        design();
    }
    last(syntax: Syntax): uint32 {
        design();
    }
    site(syntax: Syntax, slot: uint32): NodeId {
        design();
    }
}

export class Kinds {
    applications: List<Application | ConstructorUse>;

    constructor() {
        design();
    }

    declare(
        this: mut<Kinds>,
        bindings: Bindings,
        types: mut<Types>,
        owner: DeclarationId,
        annotations: Annotations,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    // [lld] Register the roles when reserving binders. Complete the overload shape only after
    // [lld] resolving the actual types of all static domains, including delayed ones.
    finish(this: mut<Kinds>, types: Types, owner: DeclarationId, count: uint32): void {
        design();
    }

    domain(types: Types, parameter: Variable): Domain {
        design();
    }

    shape(owner: DeclarationId): uint32 {
        design();
    }

    expect(
        this: mut<Kinds>,
        syntax: Syntax,
        types: Types,
        target: NodeId,
        owner: DeclarationId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    expectDefault(this: mut<Kinds>, bindings: Bindings, types: Types, binder: NodeId, application: Application): void {
        design();
    }

    // [lld] Grouping, conjunction and choice preserve a requested condition role.
    // [lld] Arguments of an atom retain their own declared roles.
    expectCondition(this: mut<Kinds>, syntax: Syntax, root: NodeId): void {
        design();
    }

    // [lld] Only the intersection checks its thread qualifiers. In condition
    // [lld] position every child instead supplies its own test.
    qualify(this: mut<Kinds>, syntax: Syntax, root: NodeId): void {
        design();
    }

    qualifier(node: NodeId): boolean {
        design();
    }

    // [lld] A kind declaration, even one diagnosed as invalid, is never
    // [lld] considered again as a predicate on a value parameter.
    declaresKind(binder: NodeId): boolean {
        design();
    }

    condition(node: NodeId): boolean {
        design();
    }

    staticBinder(node: NodeId): StaticInput | null {
        design();
    }

    binder(node: NodeId): NodeId | null {
        design();
    }

    apply(
        this: mut<Kinds>,
        syntax: Syntax,
        types: Types,
        use: ConstructorUse,
        constructor: TypeId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
