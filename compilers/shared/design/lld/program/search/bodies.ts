/** [lld]
 * Owns: Lower, solve effects, verify and deliver a group of bodies for publication or evaluation
 * Collect the diagnostics of independent requests. A failed body projection leaves its group
 * incomplete. Do not publish the group or verify callers against partial loan information.
 * Pass the project's driver source to both eager and on-demand generic proofs.
 * Excludes: Choosing the group
 */

import type { Sources } from "../templates/sources.js";
import type { DriverSource } from "../../source/project.js";
import { design } from "../../design.js";
import type { IdList } from "../../base/identity/list.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Activations } from "./activations.js";
import { type AppliedOperand } from "../templates/requests.js";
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

export class Bodies {
    observe(this: mut<Bodies>): void {
        design();
    }
    intoSources(this: owned<Bodies>): Sources {
        design();
    }
    constructor(driver: DriverSource | null) {
        design();
    }

    blamed(key: InstanceKey): boolean {
        design();
    }

    blame(this: mut<Bodies>, key: InstanceKey, before: uint32, reports: Reports): void {
        design();
    }

    prove(this: mut<Bodies>, bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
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

    review(headers: mut<Headers>, demand: mut<Demand>, index: uint32, reports: mut<Reports>): void {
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

    finish(
        this: mut<Bodies>,
        before: uint32,
        headers: Headers,
        demand: Demand,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
