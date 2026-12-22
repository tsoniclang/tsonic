import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import type { Body } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import type { InstanceId, InstanceKey } from "../core/key.js";
import { issueDROP03 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { lower } from "../lowering/lower.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../platform/list.js";
import { type HeaderTasks, resolveHeaders } from "../signatures/headers.js";
import type { Headers } from "../signatures/publication.js";
import { Constructor, Routine } from "../syntax/declaration.js";
import { routineFunction, routineMethod, routineStaticMethod } from "../syntax/declaration-roles.js";
import { kindNever } from "../types/domains.js";
import { checkConstructors } from "../typing/construction.js";
import { checkBody } from "../typing/check.js";
import { Context, preparePrimitives, unwritten } from "../typing/context.js";
import { type Effects, solve, Summaries } from "../verify/effects.js";
import { Handover } from "../verify/handover.js";
import { instanceOwner, Replacements } from "../verify/replacement.js";
import { scan } from "../verify/scan.js";
import { verify } from "../verify/verify.js";
import { publish } from "./declarations.js";
import { Demand } from "./demand.js";
import { application, library, type Roots } from "./entries.js";
import { Program, ProgramRows } from "./program.js";
import { ResolvedTargets } from "./targets.js";
import { BodyEvidence, sites } from "./sites.js";

function translate(context: mut<Context>, demand: mut<Demand>, constants: mut<Arena<Constant>>, reports: mut<Reports>): Body | null {
    const node = context.bindings.definition(context.declaration);
    const data = context.bindings.syntax().production(node);
    if (is<Routine>(data)) {
        const role = data.modifiers.role;
        if (!role.same(routineFunction) && !role.same(routineMethod) && !role.same(routineStaticMethod)) return unwritten(node);
        if (data.modifiers.suspension !== null || data.parameters.typeParameters !== null) return unwritten(node);
    } else if (!is<Constructor>(data)) return unwritten(node);
    const typed = checkBody(context, reports);
    if (typed === null || !demand.calls(context.headers, context.declaration, typed, reports)) return null;
    return lower(typed, new ResolvedTargets(context.headers, demand), constants, reports);
}

class Bodies {
    private pending: List<Body | null>;
    private privateConstants: Arena<Constant>;
    private published: uint32;

    constructor() {
        this.pending = createList<Body | null>();
        this.privateConstants = new Arena<Constant>();
        this.published = 0;
    }

    private drain(this: mut<Bodies>, bindings: Bindings, headers: mut<Headers>, demand: mut<Demand>,
        constants: mut<Arena<Constant>>, reports: mut<Reports>): boolean {
        while (rowCount(this.pending) < demand.count()) {
            const id = demand.at(rowCount(this.pending));
            const result = headers.bodyResult(id);
            if (result === null) return unwritten(bindings.definition(id));
            let context = new Context(bindings, headers, id, result);
            const body = translate(context, demand, constants, reports);
            if (reports.stopped()) return false;
            appendRow(this.pending, move(body));
        }
        return true;
    }

    collect(this: mut<Bodies>, bindings: Bindings, headers: mut<Headers>, demand: mut<Demand>,
        rows: mut<ProgramRows>, reports: mut<Reports>): boolean {
        if (!this.drain(bindings, headers, demand, rows.constants, reports)) return false;
        this.published = demand.close();
        demand.publish(headers, rows);
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (headers.bodyResult(id) !== null && demand.reserveDefinition(headers, id, reports) === null) return false;
        }
        let constants = new Arena<Constant>();
        if (!this.drain(bindings, headers, demand, constants, reports)) return false;
        this.privateConstants = move(constants);
        return true;
    }

    effects(bindings: Bindings, headers: Headers, demand: Demand, rows: ProgramRows, reports: mut<Reports>): Effects | null {
        let summaries = new Summaries();
        for (let i: uint32 = 0; i < demand.count(); i += 1) {
            const type = headers.bodyResult(demand.at(i));
            if (type === null) throw new Error("Missing result for body");
            summaries.declare(!headers.types().kind(type).same(kindNever));
        }
        const syntax = bindings.syntax();
        for (let i: uint32 = 0; i < demand.count(); i += 1) {
            const body = rowAt(this.pending, i);
            if (body === null) continue;
            const instance = new Id<InstanceKey>(i);
            const evidence = i < this.published ? new BodyEvidence(syntax, rows.constants, demand, headers, instance)
                : new BodyEvidence(syntax, this.privateConstants, demand, headers, instance);
            if (!scan(summaries, instance, body, evidence, reports)) return null;
        }
        return solve(move(summaries));
    }

    finish(this: owned<Bodies>, bindings: Bindings, headers: Headers, demand: Demand,
        rows: mut<ProgramRows>, reports: mut<Reports>): void {
        const effects = this.effects(bindings, headers, demand, rows, reports);
        if (effects === null) return;
        const syntax = bindings.syntax();
        let replacements = new Replacements();
        for (let i: uint32 = 0; i < demand.count(); i += 1) {
            const body = exchangeRow<Body | null>(this.pending, i, null);
            if (body === null) continue;
            const instance = new Id<InstanceKey>(i);
            const evidence = i < this.published ? new BodyEvidence(syntax, rows.constants, demand, headers, instance)
                : new BodyEvidence(syntax, this.privateConstants, demand, headers, instance);
            let handover = new Handover(instanceOwner(instance), replacements);
            const checked = verify(move(body), effects, evidence, handover, reports);
            if (reports.stopped()) return;
            if (checked === null || i >= this.published || reports.hasErrors()) continue;
            publish(bindings, headers, demand.at(i), move(checked), rows);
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
    let demand = new Demand(bindings);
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
