import { Bodies } from "./bodies.js";
import { type InstanceId } from "../core/key.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Bindings } from "../names/scopes.js";
import { move, type mut } from "../platform/core.js";
import { type HeaderTasks, resolveHeaders } from "../signatures/headers.js";
import type { Headers } from "../signatures/completed.js";
import { checkConstructors } from "../typing/construction.js";
import { preparePrimitives } from "../typing/context.js";
import { Demand } from "./demand.js";
import { application, library, type Roots } from "./entries.js";
import { prerequisites } from "./prerequisites.js";
import { Program, ProgramRows } from "./program.js";
import { sites } from "./sites.js";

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
    if (!prerequisites(bindings, tasks, reports)) return null;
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
