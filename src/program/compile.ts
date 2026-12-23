import { Constants } from "./constants.js";
import { Initializers } from "./initializers.js";
import { Bodies } from "./bodies.js";
import { type InstanceId } from "../core/key.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Bindings } from "../names/scopes.js";
import { move, type mut } from "../platform/core.js";
import { type HeaderTasks, resolveHeaders } from "../signatures/headers.js";
import { checkConstructors } from "../typing/construction.js";
import { preparePrimitives } from "../typing/context.js";
import { Demand } from "./demand.js";
import { application, library, type Roots } from "./entries.js";
import { prerequisites } from "./prerequisites.js";
import { Program, ProgramRows } from "./program.js";
import { sites } from "./sites.js";

export function compile(bindings: Bindings, roots: Roots, reports: mut<Reports>): Program | null {
    const syntax = bindings.syntax();
    let resolved = resolveHeaders(bindings, reports);
    if (resolved === null || reports.hasErrors() || reports.stopped()) return null;
    let tasks: HeaderTasks = move(resolved);
    preparePrimitives(tasks.editTypes());
    let bodies = new Bodies();
    const evaluations = prerequisites(bindings, tasks, bodies, reports);
    if (evaluations === null) return null;
    let requests = new Initializers();
    if (!requests.prepare(bindings, tasks, reports)) return null;
    if (reports.hasErrors()) {
        const next = requests.remaining(bindings);
        if (next !== null) {
            let headers = tasks.available(next);
            let rest = new Constants(move(requests), move(evaluations));
            rest.independent(bindings, headers, bodies, reports);
        }
        return null;
    }
    let constants = new Constants(move(requests), move(evaluations));
    if (!tasks.finishDomains(syntax, reports) || !tasks.finishStorage(bindings, reports)) return null;
    if (reports.hasErrors() || reports.stopped()) return null;
    let rows = new ProgramRows();
    let headers = tasks.publish(reports);
    if (!checkConstructors(bindings, headers, reports)) return null;
    let demand = new Demand(bindings, false);
    let main: InstanceId | null = null;
    if (roots.application) {
        const file = bindings.syntax().file(roots.positions.at(0));
        const entry = application(bindings, headers, file, reports);
        if (entry === null) return null;
        main = demand.reserveDefinition(headers, entry, reports);
    } else if (!library(bindings, roots, demand, rows, reports)) return null;
    if (reports.stopped() || reports.hasErrors()) return null;
    if (!bodies.prove(bindings, headers, reports)) return null;
    if (!constants.finish(demand, headers, bodies, rows, reports)) return null;
    if (!bodies.collect(bindings, headers, demand, rows, reports)) return null;
    if (!demand.contracts(headers, reports)) return null;
    bodies.finish(0, headers, demand, rows, reports);
    if (reports.hasErrors() || reports.stopped()) return null;
    const locations = sites(syntax, rows.modules, reports);
    if (locations === null) return null;
    const types = move(tasks).intoTypes();
    return new Program(move(types), move(rows), move(locations), main);
}
