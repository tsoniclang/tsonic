/** [lld]
 * Validate a question against its original site and lexical owner.
 * Fit its result to the requested input domain exactly as for a constant.
 * Visit every declared claim, including unused ones, through the same
 * resumable member step as an early demand. A projected binary signature
 * needs a unique proof before recording the implementation. Report a
 * missing bound at the written claim.
 * An arrow type can depend on the class loan paths of its inputs and result.
 * Schedule it and its consumers with the existing header tasks. As soon as
 * layouts are available, form tasks with no other prerequisites in source
 * dependency order. Never publish an owned result merely because layouts
 * have not been computed. Other inputs continue through ordinary evaluation.
 * Publish the referenced domains and aliases before forming conditions and defaults in dependency order. Seal their
 * lexical evidence before using it to derive loanless layouts. Check agreement
 * of outputs and method premises before publication. Submit each written
 * application to the same check, including defaults and constructor arguments.
 * For an ordered alias, seal a child with the projected test and its reverse
 * equalities at the true arm. A nested test inherits the nearest enclosing
 * child. Restore the parent at the false arm, before checking its first use.
 * Check each argument using the evidence at that occurrence, even in an
 * unchosen result. Reduce demanded argument types before asking for evidence.
 * A bound that uses a static calculation waits for the same selected expression
 * as a parameter type. Publish the complete premises once, then their local
 * equalities, before checking the dependent header. Never drop a conjunct
 * because a static argument is still pending.
 * Read the written parameters and result once. Reduce their open applications
 * in the declaration scope before deriving origins, checking the result layout
 * or making the signature available for inference. Retain a still undecided
 * application for substitution. Use the same input annotations for an inferred
 * result and a written one.
 * Data and work: `Headers` construction, declaration order and pass boundaries
 * Excludes: checking a function body
 * Reserve heads and all four kinds of input. Form scopes, default obligations, equations and
 * declaration claims. Check overlapping outputs and conformance before publishing claims. Submit
 * pending applications to prove or reduce when their headers become available. Never assume an
 * unfinished claim to prove itself. Report the first invalid dependency at its use.
 * Schedule each declared check as a signature dependency once its ordinary
 * bounds are in scope. Give the typing driver the declaration, binder and
 * written call site. Suspend on missing signatures through HeaderTasks.
 * Publish the selected boolean term and its site in declaration order,
 * including for unused declarations. This step never requests its truth.
 * Separate the check from the bounds handed to conformance and inference.
 */

import { design } from "../../design.js";
import { type origins, type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { Headers } from "../contracts/completed.js";
import { type InspectedHeaders, type Header } from "../types/publication.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { type TypeId, type TypeList } from "../../types/rows/type-rows.js";
import { type TypeStep } from "../../names/resolution/type-order.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { type Reports } from "../../diagnostics/reports.js";
import { type List } from "../../platform/list.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { Types } from "../../types/formation/formation.js";
import { NeedConstant, type HeaderId, type HeaderState, type PrerequisiteAnswer } from "../inputs/inputs.js";
import { ReturnSource } from "../types/results.js";
import { SignatureFormation } from "../types/annotations.js";

export class HeaderTasks {
    at(id: DeclarationId): borrow<Header | null, this> {
        design();
    }
    constructor(syntax: Syntax) {
        design();
    }

    /** [lld] Form the scalar and type each unnamed operand before ordinary selection. */
    prepareRefinement(this: mut<HeaderTasks>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        design();
    }

    editFormation(this: mut<HeaderTasks>): mut<SignatureFormation> {
        design();
    }

    declare(this: mut<HeaderTasks>, bindings: Bindings, order: List<TypeStep>, reports: mut<Reports>): boolean {
        design();
    }

    append(
        this: mut<HeaderTasks>,
        bindings: Bindings,
        id: DeclarationId,
        closed: TypeList,
        signature: TypeId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    extend(this: mut<HeaderTasks>, bindings: Bindings): void {
        design();
    }

    settle(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean {
        design();
    }

    completeResult(
        this: mut<HeaderTasks>,
        bindings: Bindings,
        id: DeclarationId,
        result: TypeId,
        returns: owned<List<ReturnSource>>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    refuseBody(this: mut<HeaderTasks>, id: DeclarationId): void {
        design();
    }
    refusedBody(id: DeclarationId): boolean {
        design();
    }
    waitsForResult(id: DeclarationId): boolean {
        design();
    }

    view(this: mut<HeaderTasks>): origins<Headers, this> {
        design();
    }

    number(this: mut<HeaderTasks>, id: DeclarationId, position: uint32): void {
        design();
    }

    term(id: DeclarationId): TypeId | null {
        design();
    }

    learn(this: mut<HeaderTasks>, node: NodeId, term: TypeId): void {
        design();
    }
    refuseAnswer(this: mut<HeaderTasks>, node: NodeId): void {
        design();
    }

    /** [lld] Validate complete headers immediately. If any type or declared
     * predicate needs evaluation, validate once after completing both.
     */
    needsEvaluation(): boolean {
        design();
    }

    taskCount(): uint32 {
        design();
    }
    consumer(site: NodeId): uint32 | null {
        design();
    }
    input(site: NodeId): NeedConstant | null {
        design();
    }
    argumentCount(): uint32 {
        design();
    }
    argument(position: uint32): NeedConstant {
        design();
    }
    state(key: HeaderId): HeaderState {
        design();
    }
    dependency(id: DeclarationId): HeaderId | null {
        design();
    }
    defaultsOf(id: DeclarationId): HeaderId | null {
        design();
    }

    // [lld] Form a member input with the member's original domain before
    // [lld] fitting to the requested domain. Do not change arithmetic domains
    // [lld] for a signature size. Retain the input occurrence for diagnostics.
    constantInput(this: mut<HeaderTasks>, bindings: Bindings, need: NeedConstant): TypeId | null {
        design();
    }

    complete(
        this: mut<HeaderTasks>,
        bindings: Bindings,
        key: HeaderId,
        reply: PrerequisiteAnswer,
        reports: mut<Reports>,
    ): HeaderState {
        design();
    }

    member(
        this: mut<HeaderTasks>,
        bindings: Bindings,
        head: NodeId,
        required: DeclarationId,
        reports: mut<Reports>,
    ): boolean | DeclarationId {
        design();
    }

    membersReady(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean {
        design();
    }

    validate(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean {
        design();
    }

    finishDomains(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean {
        design();
    }

    finishStorage(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean {
        design();
    }

    publish(this: mut<HeaderTasks>, reports: Reports): origins<Headers, this> {
        design();
    }

    count(): uint32 {
        design();
    }
    types(): borrow<Types> {
        design();
    }
    editTypes(this: mut<HeaderTasks>): mut<Types> {
        design();
    }
    /** [lld]
     * An inspection takes the declaration rows and checked substitution cache
     * directly from the finished header work. Release all transient formation state.
     */
    intoTypes(this: owned<HeaderTasks>, reports: Reports, inspected: mut<InspectedHeaders>): Types {
        design();
    }
    resolved(syntax: Syntax, id: DeclarationId): boolean {
        design();
    }

    implementation(head: NodeId, requirement: DeclarationId): DeclarationId | null {
        design();
    }

    declaredType(syntax: Syntax, id: DeclarationId): TypeId {
        design();
    }

    inferConstant(this: mut<HeaderTasks>, syntax: Syntax, id: DeclarationId, type: TypeId): void {
        design();
    }

    inferParts(this: mut<HeaderTasks>, bindings: Bindings, whole: DeclarationId, record: TypeId): void {
        design();
    }

    callableType(syntax: Syntax, id: DeclarationId): TypeId {
        design();
    }

    resultType(syntax: Syntax, id: DeclarationId): TypeId {
        design();
    }
}

export function resolveHeaders(bindings: Bindings, reports: mut<Reports>): HeaderTasks | null {
    design();
}
