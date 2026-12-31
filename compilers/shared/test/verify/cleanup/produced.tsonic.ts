import { BodyStamps } from "../../../src/core/bodies/structure.js";
import { Reports } from "../../../src/diagnostics/reports.js";
import { Closure } from "../../../src/names/bindings/closure.js";
import { Bindings, bindProject } from "../../../src/names/resolution/scopes.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../../../src/platform/core.js";
import type { InputBytes } from "../../../src/platform/input.js";
import { resolveHeaders } from "../../../src/signatures/headers/headers.js";
import { ArrowBodies, checkBody } from "../../../src/typing/bodies/check.js";
import { Unresolved } from "../../../src/typing/rows/returned.js";
import { Context, preparePrimitives, Unit } from "../../../src/typing/context/context.js";
import { Trials } from "../../../src/typing/context/trials.js";
import { SourceProject, type Progress } from "../../../src/project/project.js";
import { ModuleKey } from "../../../src/source/project.js";
import { SourceLimits, AnalysisLimits, EvaluationLimits } from "../../../src/source/limits.js";

import { Arena } from "../../../src/base/identity/arena.js";
import type { Constant } from "../../../src/core/storage/constant.js";
import { ordinaryForm } from "../../../src/core/bodies/function.js";
import { formOf } from "../../../src/program/types/declarations.js";
import { LoweringInputs, arrowsOf, lower } from "../../../src/lowering/statements/lower.js";
import { popRow, rowCount } from "../../../src/platform/list.js";
import { Demand, demandCode } from "../../../src/program/applications/demand.js";
import { ResolvedTargets } from "../../../src/program/applications/targets.js";
import { BodyEvidence } from "../../../src/program/applications/sites.js";
import { kindNever } from "../../../src/types/domains/domains.js";
import type { TypedBody } from "../../../src/typing/rows/body.js";
import { validateBody } from "../../../src/verify/checks/coverage.js";
import { askEffects, Course } from "../../../src/verify/effects/course.js";
import { Effects } from "../../../src/verify/effects/effects.js";
import { scan } from "../../../src/verify/checks/scan.js";
import { Handover } from "../../../src/verify/releases/handover.js";
import { Demands, instanceOwner } from "../../../src/verify/places/demands.js";
import { Threads } from "../../../src/verify/obligations/threads.js";
import { verify } from "../../../src/verify/checks/verify.js";

// Check a single body with the declared completion of its direct callees.
function verified(context: mut<Context>, body: TypedBody, demand: mut<Demand>, reports: mut<Reports>): boolean {
    const instance = demand.reserveDefinition(context.headers, context.declaration, reports);
    if (
        instance === null ||
        !demand.calls(context.headers, context.declaration, body, reports) ||
        !demand.contracts(context.headers, reports)
    ) {
        throw new Error("Stopped reserving a function");
    }
    let constants = new Arena<Constant>();
    const arrows = arrowsOf(body.rows, 0);
    let stamps = new BodyStamps();
    const targets = new ResolvedTargets(context.headers, demand);
    let bodies = lower(stamps, body, new LoweringInputs(arrows, targets), constants, reports);
    if (bodies === null) {
        throw new Error("Stopped lowering a function");
    }
    if (rowCount(bodies) !== 1) {
        throw new Error("Unexpected arrow");
    }
    if (
        !demand.stores(context.headers, context.declaration, bodies, reports) ||
        !demand.contracts(context.headers, reports)
    ) {
        throw new Error("No storage");
    }
    const count = demand.close();
    const lowered = popRow(bodies);
    let effects = new Effects(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const header = demand.selected(i).header;
        effects.declare(
            !context.headers.types().kind(header.bodyResult).same(kindNever),
            !formOf(header.suspension).same(ordinaryForm),
        );
    }
    const evidence = new BodyEvidence(constants, demand, context.headers, instance);
    const row = effects.row(instance);
    const escaped = scan(new Course(lowered, effects, evidence, askEffects), reports);
    if (escaped === null) {
        throw new Error("Stopped collecting effects");
    }
    effects.fail(row, escaped);
    let demands = new Demands();
    let threads = new Threads();
    let handover = new Handover(instanceOwner(instance), demands, threads, null);
    const checked = verify(move(lowered), effects, evidence, handover, reports);
    if (reports.stopped()) {
        throw new Error("Stopped during verification");
    }
    if (checked === null) {
        return false;
    }
    if (!validateBody(checked, null)) {
        throw new Error("Invalid publication");
    }
    return true;
}

// Inspect the last routine so preceding declarations are available to calls.
function check(bindings: Bindings, reports: mut<Reports>): string {
    const syntax = bindings.syntax();
    let tasks = resolveHeaders(bindings, reports);
    if (tasks === null || reports.stopped()) {
        throw new Error("Stopped at signatures");
    }
    if (reports.hasErrors()) {
        return reports.latestCode().name;
    }
    preparePrimitives(tasks.editTypes());
    if (!tasks.finishDomains(bindings, reports) || !tasks.finishStorage(bindings, reports)) {
        throw new Error("Header publication failed");
    }
    let headers = tasks.publish(reports);
    const declaration = bindings.declarationAt(bindings.count() - 1);
    const result = headers.bodyResult(declaration);
    if (result === null) {
        throw new Error("No result");
    }
    const arrows = new ArrowBodies();
    let trials = new Trials();
    let context = new Context(bindings, headers, arrows, trials, new Unit(declaration, null, result));
    const body = checkBody(context, reports);
    if (reports.hasErrors()) {
        return reports.latestCode().name;
    }
    if (body === null || is<Unresolved>(body)) {
        throw new Error("Stopped during typing");
    }
    let demand = new Demand(bindings, demandCode);
    if (!verified(context, body, demand, reports)) {
        if (reports.findingCount() === 2) {
            return "two findings";
        }
        return reports.latestCode().name;
    }
    return "ok";
}

class Input {
    readonly bindings: Bindings;
    reports: Reports;

    constructor(bindings: owned<Bindings>, reports: owned<Reports>) {
        this.bindings = move(bindings);
        this.reports = move(reports);
    }
}

function readSource(bytes: owned<InputBytes>): Input {
    let project = new SourceProject(false);
    project.input.limit().source = new SourceLimits(1, 0xffff_ffff, 1000000, 1000);
    project.input.limit().analysis = new AnalysisLimits(128, 100000000, 1000);
    project.input.limit().evaluation = new EvaluationLimits(10000, 128, 100000);
    project.input.module(new ModuleKey("app", "entry.ts", 0), move(bytes), false);
    project.input.root(new ModuleKey("app", "entry.ts", 0));
    const progress = project.finish();
    if (progress === null) {
        throw new Error("Finished project");
    }
    return bindInput(move(progress));
}

function bindInput(progress: owned<Progress>): Input {
    let reports = move(progress.reports);
    progress.reports = null;
    if (reports === null) {
        throw new Error("Admission failed");
    }
    let closure = new Closure();
    const items = progress.collection.admitted.take();
    const syntax = progress.collection.discovery.close(
        progress.collection.admitted.catalog,
        progress.collection.admitted.paths,
        closure,
        move(items),
        reports,
    );
    if (syntax === null) {
        throw new Error("Discovery failed");
    }
    const bindings = bindProject(move(syntax), closure, reports);
    if (!is<Bindings>(bindings)) {
        throw new Error("Binding failed");
    }
    return new Input(move(bindings), move(reports));
}

export function publish(bytes: owned<InputBytes>): string {
    let source = readSource(move(bytes));
    if (source.reports.hasErrors()) {
        return source.reports.latestCode().name;
    }
    return check(source.bindings, source.reports);
}
