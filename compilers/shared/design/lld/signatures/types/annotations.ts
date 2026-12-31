/** [lld]
 * Mark an interface with a static requirement before considering a value template.
 * Data and work: Form annotations from resolved sites under an owner, receiver and allowed role
 * Excludes: inferring a call
 * Resolve interface defaults under their own self. At a claim, this self denotes
 * the subject. A binary result formal is loanless both in the interface and
 * where the corresponding result is promised. Derive that fact from the resolved
 * slot, not from a list of interface names. Do not extend it to other arguments.
 * Construct alias equations under the lexical domain of each row. Check both arms for names, types,
 * kinds and legal captures. Register only an application at a use. Collect deferred bound, reduction
 * and evaluation dependencies for headers, without inspecting suppliers here.
 */

import { design } from "../../design.js";
import { type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { Requests, type BodyAnnotation } from "./requests.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { type TypeId, type TypeList } from "../../types/rows/type-rows.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Scope, ScopeId, Assumption } from "../../types/formation/bounds.js";
import type { Types } from "../../types/formation/formation.js";
import { Kinds } from "../inputs/kinds.js";
import { Substitutions } from "../../types/relations/substitution.js";
import { Annotations } from "../inputs/type-syntax.js";

class SignatureWork {
    requests: Requests;
    items: TypeList;
    kinds: Kinds;

    constructor() {
        design();
    }
}

/** [lld]
 * At a declaration the written facts already belong to its own formals.
 * Add only unconditional reverse equalities to a child. In a trial put the
 * projected premises and their reverse equalities in that child. A trial
 * cannot change a declaration's layout or publish caller obligations.
 */
export class Premises {
    constructor(scope: Scope, trial: boolean) {
        design();
    }

    add(
        this: mut<Premises>,
        types: mut<Types>,
        formal: TypeId,
        fact: Assumption,
        syntax: Syntax,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    finish(this: mut<Premises>, types: mut<Types>): ScopeId | null {
        design();
    }
}

export class SignatureFormation {
    substitutions: Substitutions;
    annotations: Annotations;

    constructor(nodes: uint32) {
        design();
    }

    /** [lld]
     * At the end of header inspection, transfer the checked substitutions
     * and their value requirements to the inspection result. Keep annotation
     * work and the formation object out of the published declarations.
     */
    takeSubstitutions(this: owned<SignatureFormation>): Substitutions {
        design();
    }

    components(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        types: mut<Types>,
        type: TypeId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    finishComponents(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        types: mut<Types>,
        start: uint32,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    work(): borrow<SignatureWork> {
        design();
    }

    editWork(this: mut<SignatureFormation>): mut<SignatureWork> {
        design();
    }

    requireOpen(): void {
        design();
    }

    publish(this: mut<SignatureFormation>): void {
        design();
    }

    close(this: mut<SignatureFormation>): void {
        design();
    }

    pair(this: mut<SignatureFormation>, write: DeclarationId, read: DeclarationId): void {
        design();
    }

    readOperator(write: DeclarationId): DeclarationId | null {
        design();
    }

    hasWork(): boolean {
        design();
    }
    mark(): uint32 {
        design();
    }

    rewind(this: mut<SignatureFormation>, mark: uint32, types: mut<Types>): void {
        design();
    }

    // [lld] Prepare each explicit input of a type-position call as a normal call argument.
    callInputs(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        types: mut<Types>,
        site: NodeId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    inputs(root: NodeId): uint32 {
        design();
    }

    input(root: NodeId, position: uint32): NodeId {
        design();
    }

    resolve(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        types: mut<Types>,
        root: NodeId,
        terms: TypeList,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    /** [lld]
     * Resolve a known declaration's unapplied constructor through the same
     * abstraction as a written type. Never infer a constructor by inverting its result.
     */
    constructorType(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        owner: DeclarationId,
        types: mut<Types>,
        written: NodeId,
        reports: mut<Reports>,
    ): TypeId | null {
        design();
    }

    /** [lld]
     * Reserve the head of a conditional alias here, even for an empty binder list,
     * before preparing any alias results. The header scheduler never interprets a range.
     */
    binders(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    declareKinds(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    defaultType(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        binder: NodeId,
        own: TypeList,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    declareAggregate(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        definition: NodeId,
        id: DeclarationId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    resume(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        types: mut<Types>,
        range: BodyAnnotation,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    // [lld] Read a condition in its own role. Keep equality on ordinary type parameters even when
    // substituted by an interface value. Keep type arguments in their declared roles.
    condition(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        types: mut<Types>,
        bound: NodeId,
        self: TypeId | null,
        reports: mut<Reports>,
    ): TypeId | null {
        design();
    }

    // [lld] Form each written requirement on its unique formal once, retaining its site.
    // Constructor entries have separate formals. A result promise belongs to its input domain.
    declareConditions(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    /** [lld]
     * Seal the root environment and establish lexical reverse
     * evidence for unconditional equalities. Do not publish entry premises to the enclosing
     * declaration. No reverse fact becomes an extra caller obligation.
     */
    sealConditions(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    // [lld] Seal the reverse implications of a complete declaration, including delayed premises.
    sealDeclaration(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    // [lld] The innermost declaration view. Null where written facts suffice.
    // [lld] Record the innermost sealed proof environment for a true-arm occurrence.
    arm(this: mut<SignatureFormation>, site: NodeId, scope: ScopeId): void {
        design();
    }

    // [lld] Choose the branch at the occurrence before falling back to its declaration.
    scopeAt(bindings: Bindings, site: NodeId): ScopeId | null {
        design();
    }

    scope(bindings: Bindings, owner: DeclarationId | null): ScopeId | null {
        design();
    }

    constraintArguments(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        types: mut<Types>,
        claim: NodeId,
        self: TypeId | null,
        reports: mut<Reports>,
    ): TypeList | null {
        design();
    }

    append(
        this: mut<SignatureFormation>,
        syntax: Syntax,
        definition: NodeId,
        closed: TypeList,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    computed(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        id: DeclarationId,
        expected: TypeId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    header(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): TypeId | null {
        design();
    }

    /** [lld] Read all written parts once, including the inputs of an inferred routine. */
    written(
        this: mut<SignatureFormation>,
        bindings: Bindings,
        id: DeclarationId,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
