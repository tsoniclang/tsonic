import { Constants } from "./constants.js";
import { Initializers } from "./initializers.js";
import { Bodies } from "./bodies.js";
import { type InstanceId } from "../core/key.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Bindings } from "../names/scopes.js";
import { type ImplicitlyCopyable, move, type mut, type owned } from "../platform/core.js";
import { type HeaderTasks, resolveHeaders } from "../signatures/headers.js";
import { checkConstructors } from "../typing/construction.js";
import { preparePrimitives } from "../typing/context.js";
import { Demand } from "./demand.js";
import { application, library, type Roots } from "./entries.js";
import { Intact } from "./intact.js";
import { Evaluations } from "./outcomes.js";
import { prerequisites } from "./prerequisites.js";
import { Program, ProgramRows } from "./program.js";
import { checkRemaining } from "./remaining.js";
import { sites } from "./sites.js";

// The initializers that do not depend on a refused declaration.
function independent(bindings: Bindings, tasks: mut<HeaderTasks>, requests: owned<Initializers>, evaluations: owned<Evaluations>,
    reports: mut<Reports>): void {
    const next = requests.remaining(bindings);
    if (next === null) return;
    let headers = tasks.available(next);
    let bodies = new Bodies();
    let rest = new Constants(move(requests), move(evaluations));
    rest.independent(bindings, headers, bodies, reports);
}

// Every value that a declaration needs, and the types of all initializers. Null after a finding.
function declarations(bindings: Bindings, tasks: mut<HeaderTasks>, bodies: mut<Bodies>, reports: mut<Reports>): Constants | null {
    let evaluations = new Evaluations(reports.evaluation());
    const ready = !reports.hasErrors() && prerequisites(bindings, tasks, bodies, evaluations, reports);
    if (reports.stopped()) return null;
    const intact = ready ? null : Intact.after(bindings, tasks, reports);
    let requests = new Initializers();
    if (reports.stopped() || !requests.prepare(bindings, tasks, intact, reports)) return null;
    if (reports.hasErrors()) {
        independent(bindings, tasks, move(requests), move(evaluations), reports);
        return null;
    }
    const syntax = bindings.syntax();
    if (!tasks.finishDomains(syntax, reports) || !tasks.finishStorage(bindings, reports)) return null;
    return reports.hasErrors() ? null : new Constants(move(requests), move(evaluations));
}

// Where the program starts. A library has no main function.
class Start implements ImplicitlyCopyable {
    readonly main: InstanceId | null;

    constructor(main: InstanceId | null) { this.main = main; }
}

// Null after a finding.
function build(bindings: Bindings, tasks: mut<HeaderTasks>, roots: Roots, rows: mut<ProgramRows>, reports: mut<Reports>): Start | null {
    let bodies = new Bodies();
    const found = declarations(bindings, tasks, bodies, reports);
    if (found === null) return null;
    let constants = move(found);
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
    return reports.hasErrors() || reports.stopped() ? null : new Start(main);
}

export function compile(bindings: Bindings, roots: Roots, reports: mut<Reports>): Program | null {
    const resolved = resolveHeaders(bindings, reports);
    if (resolved === null || reports.stopped()) return null;
    let tasks: HeaderTasks = move(resolved);
    preparePrimitives(tasks.editTypes());
    let rows = new ProgramRows();
    const start = build(bindings, tasks, roots, rows, reports);
    if (start === null) {
        if (!reports.stopped()) checkRemaining(bindings, tasks, reports);
        return null;
    }
    const locations = sites(bindings.syntax(), rows.modules, reports);
    if (locations === null) return null;
    const types = move(tasks).intoTypes();
    return new Program(move(types), move(rows), move(locations), start.main);
}
