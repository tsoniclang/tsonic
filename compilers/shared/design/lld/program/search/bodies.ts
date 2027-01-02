/** [lld]
 * Owns: Lower, solve effects, verify and deliver a group of bodies for publication or evaluation
 * Collect the diagnostics of independent requests. A failed body projection leaves its group
 * incomplete. Do not publish the group or verify callers against partial loan information.
 * A RefusedSource precedes projection and leaves no partial layout. Keep
 * its diagnostic and an absent body in the request order. Check independent
 * bodies against complete layouts and deliver no program after a finding.
 * Pass the project's driver source to both eager and on-demand generic proofs.
 * Once effects are known, retain any extra proof of a written form under the joined
 * requirements. Check the whole group in isolation with the same verifier and solve its demands.
 * At delivery record a nonempty set of omissions once for the application, including all of its arrows.
 * Keep the extra proof of each affected body at its instance and template path, including arrows.
 * Diagnose individual applications before checking additional forms. A joined proof has no
 * single request site and must never mask the location of a failing concrete request.
 * Excludes: Choosing the group
 */

import type { Sources } from "../templates/sources.js";
import type { DriverSource } from "../../source/project.js";
import { design } from "../../design.js";
import type { BodyStamps } from "../../core/bodies/structure.js";
import type { IdList } from "../../base/identity/list.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Activations } from "./activations.js";
import { type AppliedOperand, type Origin } from "../templates/requests.js";
import type { Body } from "../../core/bodies/body.js";
import { type List } from "../../platform/list.js";
import { type Source } from "../applications/translation.js";
import { type Roots, type Progress, type Waiting } from "./waiting.js";
import { InstanceKey } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { Demand } from "../applications/demand.js";
import { ProgramRows } from "../rows/program.js";

/** [lld] One written operand in a stored definition or in a separately supplied fragment. */
export class OperandSource {
    /** [lld] The exact expression selected by the request. */
    readonly input: Origin;
    /** [lld] A constant or question supplies its source. Null uses the input owner's stored definition. */
    readonly fragment: borrow<Source | null, fragment>;

    /** [lld] Lend the fragment only for the duration of lowering this operand. */
    constructor(input: Origin, fragment: Source | null) {
        design();
    }
}

export class Bodies {
    observe(this: mut<Bodies>): void {
        design();
    }
    intoSources(this: owned<Bodies>): Sources {
        design();
    }
    /** [lld]
     * Borrow the assembly's counter until publication. Lend it to Templates
     * for prove, require and review, to BodyOutput with the current constants
     * for body and fragment, to generated for synthetic bodies and to Expansion for applied operands. Use the
     * same counter for waitingIn and Activations. A discarded search, error,
     * trial or change of group never restores a serial.
     */
    constructor(driver: DriverSource | null, stamps: mut<BodyStamps>) {
        design();
    }

    blamed(key: InstanceKey): boolean {
        design();
    }

    blame(this: mut<Bodies>, key: InstanceKey, before: uint32, reports: Reports): void {
        design();
    }

    prove(
        this: mut<Bodies>,
        bindings: Bindings,
        headers: mut<Headers>,
        group: mut<Demand>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    fragment(
        this: mut<Bodies>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        source: Source,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    select(this: mut<Bodies>, bindings: Bindings, headers: Headers): void {
        design();
    }
    selected(): IdList<Declaration> {
        design();
    }
    applied(): boolean {
        design();
    }

    begin(this: mut<Bodies>): void {
        design();
    }

    /** [lld] Start a private group's trial from an initializer or a question using this project's stamps. */
    searchFragment(
        this: mut<Bodies>,
        search: mut<Activations>,
        headers: mut<Headers>,
        source: Source,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    /** [lld] Lend the stored definition and the disjoint stamp source to the same activation search. */
    searchDefinition(
        this: mut<Bodies>,
        search: mut<Activations>,
        headers: mut<Headers>,
        id: DeclarationId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    /** [lld]
     * Lower the private group's operand into its current constants with the
     * project counter. Use the supplied fragment or the stored owner for a
     * declaration. Keep the group of arrows with the resulting body.
     */
    lowerOperand(
        this: mut<Bodies>,
        headers: mut<Headers>,
        group: mut<Demand>,
        operand: OperandSource,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): List<Body> | null {
        design();
    }

    texts(
        this: mut<Bodies>,
        headers: mut<Headers>,
        group: mut<Demand>,
        search: mut<Activations>,
        waiting: List<Waiting>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    expand(
        this: mut<Bodies>,
        headers: mut<Headers>,
        group: mut<Demand>,
        search: mut<Activations>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    expandAll(
        this: mut<Bodies>,
        headers: mut<Headers>,
        group: mut<Demand>,
        search: mut<Activations>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    waiting(
        this: mut<Bodies>,
        roots: Roots,
        headers: mut<Headers>,
        progress: mut<Progress>,
        reports: mut<Reports>,
    ): List<Waiting> {
        design();
    }

    add(this: mut<Bodies>, id: DeclarationId): void {
        design();
    }

    appliedOperand(
        this: mut<Bodies>,
        headers: mut<Headers>,
        group: mut<Demand>,
        input: AppliedOperand,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    settle(this: mut<Bodies>): void {
        design();
    }

    /** [lld] A review can build temporary bodies and therefore consumes serials even on rejection. */
    review(this: mut<Bodies>, headers: mut<Headers>, demand: mut<Demand>, index: uint32, reports: mut<Reports>): void {
        design();
    }

    keep(this: mut<Bodies>, id: DeclarationId, source: owned<Source>): void {
        design();
    }

    refused(bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): void {
        design();
    }

    has(id: DeclarationId): boolean {
        design();
    }
    source(id: DeclarationId): borrow<Source, this> {
        design();
    }

    operand(this: mut<Bodies>, first: uint32, group: owned<List<Body>>): void {
        design();
    }

    verifyRequests(
        this: mut<Bodies>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    collect(
        this: mut<Bodies>,
        bindings: Bindings,
        headers: mut<Headers>,
        demand: mut<Demand>,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    /** [lld] Early evaluation supplies no symbolic table. In the final assembly borrow the symbolic
     * table and its one settled proof for all open forms. Require the proof of every generic body.
     * Only the closed table and its own effects and constants verify the individual applications. */
    finish(
        this: mut<Bodies>,
        before: uint32,
        headers: Headers,
        demand: Demand,
        symbolic: Demand | null,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
