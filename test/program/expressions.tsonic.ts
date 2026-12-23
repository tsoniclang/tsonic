import { Arena } from "../../src/base/arena.js";
import type { Constant } from "../../src/core/constant.js";
import type { InstanceKey } from "../../src/core/key.js";
import { Uint32Vector } from "../../src/base/uint32-vector.js";
import { Problems } from "../../src/diagnostics/admission.js";
import { Reports } from "../../src/diagnostics/reports.js";
import { addModule, addRoot, createProject, limitAnalysis, limitEvaluation, limitSource } from "../../src/index.js";
import { arrowsOf, lower } from "../../src/lowering/lower.js";
import { Closure } from "../../src/names/closure.js";
import { selectRoots } from "../../src/names/modules.js";
import { ModulePaths } from "../../src/names/paths.js";
import { type Bindings, bindProject } from "../../src/names/scopes.js";
import { Error, is, move, type borrow, type mut, type owned, type uint32 } from "../../src/platform/core.js";
import { popRow, rowCount } from "../../src/platform/list.js";
import type { InputBytes } from "../../src/platform/input.js";
import { Demand } from "../../src/program/demand.js";
import { ResolvedTargets } from "../../src/program/targets.js";
import { BodyEvidence } from "../../src/program/sites.js";
import { admit } from "../../src/project/input.js";
import { resolveHeaders } from "../../src/signatures/headers.js";
import { kindNever } from "../../src/types/domains.js";
import { typeName } from "../../src/types/type-names.js";
import type { TypedBody, TypedRows } from "../../src/typing/body.js";
import { ArrowBodies, checkBody } from "../../src/typing/check.js";
import { Context, preparePrimitives, Unit } from "../../src/typing/context.js";
import { Trials } from "../../src/typing/trials.js";
import { DirectCall, Read } from "../../src/typing/expressions.js";
import { SourceFacts } from "../../src/typing/observations.js";
import { Return, Sequence } from "../../src/typing/statements.js";

import { solve, Summaries } from "../../src/verify/effects.js";
import { scan } from "../../src/verify/scan.js";
import { Handover } from "../../src/verify/handover.js";
import { Demands, instanceOwner } from "../../src/verify/demands.js";
import { Threads } from "../../src/verify/threads.js";
import { verify } from "../../src/verify/verify.js";

// Check a single body with the declared completion of its direct callees.
function verified(context: mut<Context>, body: TypedBody, demand: mut<Demand>, reports: mut<Reports>): boolean {
    const instance = demand.reserveDefinition(context.headers, context.declaration, reports);
    if (instance === null || !demand.calls(context.headers, context.declaration, body, reports) || !demand.contracts(context.headers, reports)) throw new Error("Stopped reserving a function");
    const count = demand.close();
    let constants = new Arena<Constant>();
    const arrows = arrowsOf(body.rows, 0);
    let bodies = lower(body, arrows, new ResolvedTargets(context.headers, demand), constants, reports);
    if (bodies === null) throw new Error("Stopped lowering a function");
    if (rowCount(bodies) !== 1) throw new Error("Unexpected arrow");
    const lowered = popRow(bodies);
    let summaries = new Summaries(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const result = context.headers.bodyResult(demand.at(i));
        if (result === null) throw new Error("Missing result");
        summaries.declare(!context.headers.types().kind(result).same(kindNever), false);
    }
    const evidence = new BodyEvidence(constants, demand, context.headers, instance);
    if (!scan(summaries, instance, lowered, evidence, reports)) throw new Error("Stopped collecting effects");
    const effects = solve(move(summaries));
    let demands = new Demands();
    let threads = new Threads();
    let handover = new Handover(instanceOwner(instance), demands, threads, null);
    const checked = verify(move(lowered), effects, evidence, handover, reports);
    if (reports.stopped()) throw new Error("Stopped during verification");
    return checked !== null;
}

// Inspect the last routine so preceding declarations are available to calls.
function check(bindings: Bindings, reports: mut<Reports>): string {
    const syntax = bindings.syntax();
    let tasks = resolveHeaders(bindings, reports);
    if (tasks === null || reports.stopped()) throw new Error("Stopped at signatures");
    if (reports.hasErrors()) return reports.latestCode().name;
    preparePrimitives(tasks.editTypes());
    if (!tasks.finishDomains(syntax, reports) || !tasks.finishStorage(bindings, reports)) {
        throw new Error("Header publication failed");
    }
    let headers = tasks.publish(reports);
    const declaration = bindings.declarationAt(bindings.count() - 1);
    const result = headers.bodyResult(declaration);
    if (result === null) throw new Error("No result");
    const arrows = new ArrowBodies();
    let trials = new Trials();
    let context = new Context(bindings, headers, arrows, trials, new Unit(declaration, null, result));
    const body = checkBody(context, reports);
    if (reports.hasErrors()) return reports.latestCode().name;
    if (body === null) throw new Error("Stopped during typing");
    let demand = new Demand(bindings, false);
    if (!verified(context, body, demand, reports)) {
        if (reports.findingCount() === 2) return "two findings";
        return reports.latestCode().name;
    }
    const rows: borrow<TypedRows> = body.rows;
    const block = rows.statements.at(body.root).action;
    if (!is<Sequence>(block)) throw new Error("Expected a function block");
    if (block.count === 0) return "ok";
    const last = rows.statements.at(rows.child(block, block.count - 1)).action;
    if (!is<Return>(last) || last.value === null) return "ok";
    const id = last.value;
    let facts = new SourceFacts<InstanceKey>(syntax.count());
    facts.record(bindings, rows);
    const row = rows.expressions.at(id);
    const observed = facts.typeAt(row.node);
    if (observed === null || !observed.same(row.type)) throw new Error("Missing expression type");
    const meaning = row.meaning;
    const definition = facts.definitionAt(row.node);
    if (is<Read>(meaning) && (definition === null || !definition.same(rows.locals.at(meaning.local).site))) {
        throw new Error("Wrong local declaration");
    }
    if (is<DirectCall>(meaning)) {
        if (definition === null || !definition.same(bindings.definition(meaning.target.declaration))) throw new Error("Wrong callee");
        if (facts.selectedAt(row.node) !== null) throw new Error("Premature instance");
        const target = demand.instance(meaning.target);
        facts.select(row.node, target);
        const selected = facts.selectedAt(row.node);
        if (selected === null || !selected.same(target)) throw new Error("Missing published instance");
    }
    const value = rows.known.test(rows.expressions, id);
    if (value !== null) return value ? "true" : "false";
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
    let project = createProject(false, true);
    limitSource(project, 1, 0xffff_ffff, 1000000, 1000);
    limitAnalysis(project, 128, 100000000, 1000);
    limitEvaluation(project, 10000, 128, 100000);
    addModule(project, "app", "entry.ts", move(bytes));
    addRoot(project, "app", "entry.ts");
    let issues = new Problems();
    const input = admit(project, issues);
    if (input === null) throw new Error("Admission failed");
    const roots = selectRoots(input, issues);
    if (roots === null) throw new Error("Root selection failed");
    const paths = ModulePaths.create(input, issues);
    if (paths === null) throw new Error("Module paths failed");
    let reports = new Reports(input.limits(), move(issues).takeWork());
    let positions = new Uint32Vector(input.rootCount());
    let closure = new Closure();
    const syntax = closure.discover(move(input), roots, paths, positions, reports);
    if (syntax === null) throw new Error("Discovery failed");
    const bindings = bindProject(move(syntax), closure, true, reports);
    if (bindings === null) throw new Error("Binding failed");
    return new Input(move(bindings), move(reports));
}

export function expression(bytes: owned<InputBytes>): string {
    let source = readSource(move(bytes));
    if (source.reports.hasErrors()) return source.reports.latestCode().name;
    return check(source.bindings, source.reports);
}
