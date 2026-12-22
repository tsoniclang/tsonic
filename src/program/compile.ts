import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import type { Constant } from "../core/constant.js";
import type { InstanceId, InstanceKey } from "../core/key.js";
import { issueDROP03 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { type HeaderTasks, resolveHeaders } from "../signatures/headers.js";
import type { Headers } from "../signatures/publication.js";
import { Routine } from "../syntax/declaration.js";
import { checkConstructors } from "../typing/construction.js";
import { preparePrimitives } from "../typing/context.js";
import type { Effects } from "../verify/effects.js";
import { Handover } from "../verify/handover.js";
import { instanceOwner, Replacements } from "../verify/replacement.js";
import { verify } from "../verify/verify.js";
import { publish } from "./declarations.js";
import { Demand } from "./demand.js";
import { application, library, type Roots } from "./entries.js";
import { Program, ProgramRows } from "./program.js";
import { BodyEvidence, sites } from "./sites.js";
import { Pending } from "./pending.js";
import { Templates } from "./templates.js";

class Bodies {
    private pending: Pending;
    private templates: Templates;

    constructor() {
        this.pending = new Pending();
        this.templates = new Templates();
    }

    private drain(this: mut<Bodies>, headers: mut<Headers>, demand: mut<Demand>, constants: mut<Arena<Constant>>,
        reports: mut<Reports>): boolean {
        while (this.pending.count() < demand.count()) {
            const body = this.templates.body(headers, demand, this.pending.count(), constants, reports);
            if (reports.stopped()) return false;
            this.pending.add(move(body));
        }
        return true;
    }

    collect(this: mut<Bodies>, bindings: Bindings, headers: mut<Headers>, demand: mut<Demand>,
        rows: mut<ProgramRows>, reports: mut<Reports>): boolean {
        if (!this.templates.prove(bindings, headers, reports)) return false;
        if (!this.drain(headers, demand, rows.constants, reports)) return false;
        this.pending.published = demand.close();
        demand.publish(headers, rows);
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (headers.bodyResult(id) === null || this.templates.has(id)) continue;
            if (demand.reserveDefinition(headers, id, reports) === null) return false;
        }
        let constants = new Arena<Constant>();
        if (!this.drain(headers, demand, constants, reports)) return false;
        this.pending.privateConstants = move(constants);
        return true;
    }

    finish(this: owned<Bodies>, bindings: Bindings, headers: Headers, demand: Demand,
        rows: mut<ProgramRows>, reports: mut<Reports>): void {
        const effects = this.pending.effects(bindings, headers, demand, rows.constants, reports);
        if (effects === null) return;
        const syntax = bindings.syntax();
        let replacements = new Replacements();
        for (let i: uint32 = 0; i < demand.count(); i += 1) {
            const body = this.pending.take(i);
            if (body === null) continue;
            const instance = new Id<InstanceKey>(i);
            const evidence = i < this.pending.published ? new BodyEvidence(syntax, rows.constants, demand, headers, instance)
                : new BodyEvidence(syntax, this.pending.privateConstants, demand, headers, instance);
            let handover = new Handover(instanceOwner(instance), replacements);
            const checked = verify(move(body), effects, evidence, handover, reports);
            if (reports.stopped()) return;
            if (checked === null || i >= this.pending.published || reports.hasErrors()) continue;
            publish(bindings, headers, demand.selected(i), move(checked), rows);
        }
        if (this.hooks(bindings, demand, effects, reports)) replacements.solve(reports);
    }

    // A cleanup method lets no error out. Nobody could catch it.
    private hooks(bindings: Bindings, demand: Demand, effects: Effects, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        for (let i: uint32 = 0; i < demand.count(); i += 1) {
            const id = demand.at(i);
            if (!demand.layouts.hooked(id) || !effects.fails(new Id<InstanceKey>(i))) continue;
            const node = bindings.definition(id);
            const data = syntax.production(node);
            if (!is<Routine>(data) || data.body === null) throw new Error("Expected the block of a cleanup method");
            const block = syntax.span(data.body.of(node));
            if (!reports.report(Finding.plain(issueDROP03, block, demand.layouts.definition(id)))) return false;
        }
        return true;
    }
}

function assemble(bindings: Bindings, headers: mut<Headers>, roots: Roots, rows: mut<ProgramRows>,
    reports: mut<Reports>): InstanceId | null {
    let demand = new Demand(bindings, false);
    let main: InstanceId | null = null;
    if (roots.application) {
        const file = bindings.syntax().file(roots.positions.at(0));
        const entry = application(bindings, headers, file, reports);
        if (entry === null) return null;
        main = demand.reserveDefinition(headers, entry, reports);
    } else if (!library(bindings, roots, demand, rows, reports)) return null;
    if (reports.stopped()) return null;
    let bodies = new Bodies();
    if (!bodies.collect(bindings, headers, demand, rows, reports)) return null;
    if (!demand.contracts(headers, reports)) return null;
    move(bodies).finish(bindings, headers, demand, rows, reports);
    return main;
}

export function compile(bindings: Bindings, roots: Roots, reports: mut<Reports>): Program | null {
    const syntax = bindings.syntax();
    let resolved = resolveHeaders(bindings, reports);
    if (resolved === null || reports.hasErrors() || reports.stopped()) return null;
    let tasks: HeaderTasks = move(resolved);
    preparePrimitives(tasks.editTypes());
    if (!tasks.finishDomains(syntax, reports) || !tasks.finishStorage(bindings, reports)) return null;
    if (reports.hasErrors() || reports.stopped()) return null;
    let rows = new ProgramRows();
    let headers = tasks.publish(reports);
    if (!checkConstructors(bindings, headers, reports)) return null;
    const main = assemble(bindings, headers, roots, rows, reports);
    if (reports.hasErrors() || reports.stopped()) return null;
    const locations = sites(syntax, rows.modules, reports);
    if (locations === null) return null;
    const types = move(tasks).intoTypes();
    return new Program(move(types), move(rows), move(locations), main);
}
