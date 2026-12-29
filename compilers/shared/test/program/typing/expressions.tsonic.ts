import { BodyStamps } from "../../../src/core/bodies/structure.js";
import { Arena } from "../../../src/base/identity/arena.js";
import type { Constant } from "../../../src/core/storage/constant.js";

import { Counter } from "../../../src/diagnostics/counter.js";
import { budgetWork } from "../../../src/diagnostics/dimensions.js";
import { Asked, TypeSearch } from "../../../src/signatures/descriptions/described.js";
import { AliasHeader } from "../../../src/signatures/types/publication.js";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "../../../src/source/limits.js";
import { Descriptions } from "../../../src/types/rows/described.js";
import { Reports } from "../../../src/diagnostics/reports.js";
import { addModule, addRoot, createProject, limitAnalysis, limitEvaluation, limitSource } from "../../../src/index.js";
import { LoweringInputs, arrowsOf, lower } from "../../../src/lowering/statements/lower.js";
import { Closure } from "../../../src/names/bindings/closure.js";
import { Bindings, bindProject } from "../../../src/names/resolution/scopes.js";
import { Error, is, move, type borrow, type mut, type owned, type uint32 } from "../../../src/platform/core.js";
import { popRow, rowCount } from "../../../src/platform/list.js";
import type { InputBytes } from "../../../src/platform/input.js";
import { Demand, demandCode } from "../../../src/program/applications/demand.js";
import { ResolvedTargets } from "../../../src/program/applications/targets.js";
import { BodyEvidence } from "../../../src/program/applications/sites.js";
import type { Progress } from "../../../src/project/project.js";
import { resolveHeaders } from "../../../src/signatures/headers/headers.js";
import { kindNever } from "../../../src/types/domains/domains.js";
import { typeName } from "../../../src/types/rows/type-names.js";
import type { TypedBody, TypedRows } from "../../../src/typing/rows/body.js";
import { ArrowBodies, checkBody } from "../../../src/typing/bodies/check.js";
import { Unresolved } from "../../../src/typing/rows/returned.js";
import { Context, preparePrimitives, Unit } from "../../../src/typing/context/context.js";
import { Trials } from "../../../src/typing/context/trials.js";

import { Return, Sequence } from "../../../src/typing/rows/statements.js";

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
    const count = demand.close();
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
    const lowered = popRow(bodies);
    let effects = new Effects(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const result = context.headers.bodyResult(demand.at(i));
        if (result === null) {
            throw new Error("Missing result");
        }
        effects.declare(!context.headers.types().kind(result).same(kindNever), false);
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
    return checked !== null;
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
    const rows: borrow<TypedRows> = body.rows;
    const block = rows.statements.at(body.root).action;
    if (!is<Sequence>(block)) {
        throw new Error("Expected a function block");
    }
    if (block.count === 0) {
        return "ok";
    }
    const last = rows.statements.at(rows.child(block, block.count - 1)).action;
    if (!is<Return>(last) || last.value === null) {
        return "ok";
    }
    const id = last.value;
    const value = rows.known.test(rows.expressions, id);
    if (value !== null) {
        return value ? "true" : "false";
    }
    return typeName(context.headers.types().kind(rows.expressions.at(id).type));
}

class Input {
    readonly bindings: Bindings;
    reports: Reports;

    constructor(bindings: owned<Bindings>, reports: owned<Reports>) {
        this.bindings = move(bindings);
        this.reports = move(reports);
    }
}

export function readSource(bytes: owned<InputBytes>): Input {
    let project = createProject(false);
    limitSource(project, 1, 0xffff_ffff, 1000000, 1000);
    limitAnalysis(project, 128, 100000000, 1000);
    limitEvaluation(project, 10000, 128, 100000);
    addModule(project, "app", "entry.ts", move(bytes));
    addRoot(project, "app", "entry.ts");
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

export function expression(bytes: owned<InputBytes>): string {
    let source = readSource(move(bytes));
    if (source.reports.hasErrors()) {
        return source.reports.latestCode().name;
    }
    return check(source.bindings, source.reports);
}

// Only the search through the closed type spends this budget.
export function descriptionFits(bytes: owned<InputBytes>, work: uint32): boolean {
    let source = readSource(move(bytes));
    const bindings: borrow<Bindings> = source.bindings;
    let tasks = resolveHeaders(bindings, source.reports);
    if (tasks === null || source.reports.hasErrors()) {
        throw new Error("Bad test alias");
    }
    if (!tasks.finishDomains(bindings, source.reports) || !tasks.finishStorage(bindings, source.reports)) {
        throw new Error("Header publication failed");
    }
    let headers = tasks.publish(source.reports);
    const id = bindings.declarationAt(0);
    const header = headers.at(id);
    if (!is<AliasHeader>(header)) {
        throw new Error("Expected a type alias");
    }
    const subject = header.target;
    const site = bindings.syntax().span(bindings.nameNode(id));
    const limits = new ProjectLimits(
        new SourceLimits(1, 1000, 1000, 10),
        new AnalysisLimits(128, work, 100),
        new EvaluationLimits(1000, 100, 1000),
    );
    let reports = new Reports(limits, new Counter(budgetWork, work));
    let search = new TypeSearch(bindings, new Asked(site, null));
    let descriptions = new Descriptions();
    return search.follow(headers, subject, descriptions, reports);
}
