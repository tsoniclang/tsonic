import { Id } from "../../src/base/id.js";
import type { InstanceKey } from "../../src/core/key.js";
import { Uint32Vector } from "../../src/base/uint32-vector.js";
import { Problems } from "../../src/diagnostics/admission.js";
import { Reports } from "../../src/diagnostics/reports.js";
import { addModule, addRoot, createProject, limitAnalysis, limitEvaluation, limitSource } from "../../src/index.js";
import { Closure } from "../../src/names/closure.js";
import { selectRoots } from "../../src/names/modules.js";
import { ModulePaths } from "../../src/names/paths.js";
import { type Bindings, bindProject } from "../../src/names/scopes.js";
import { Error, is, move, type borrow, type mut, type owned } from "../../src/platform/core.js";
import type { InputBytes } from "../../src/platform/input.js";
import { admit } from "../../src/project/input.js";
import { resolveHeaders } from "../../src/signatures/headers.js";
import { typeName } from "../../src/types/type-names.js";
import type { TypedRows } from "../../src/typing/body.js";
import { checkBody } from "../../src/typing/check.js";
import { Context, preparePrimitives } from "../../src/typing/context.js";
import { DirectCall, Read } from "../../src/typing/expressions.js";
import { SourceFacts } from "../../src/typing/observations.js";
import { Return, Sequence } from "../../src/typing/statements.js";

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
    const headers = tasks.publish(reports);
    const declaration = bindings.declarationAt(bindings.count() - 1);
    const result = headers.bodyResult(declaration);
    if (result === null) throw new Error("No result");
    const context = new Context(bindings, headers, declaration, result);
    const body = checkBody(context, reports);
    if (reports.hasErrors()) return reports.latestCode().name;
    if (body === null) throw new Error("Stopped during typing");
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
        if (definition === null || !definition.same(bindings.definition(meaning.target))) throw new Error("Wrong callee");
        if (facts.selectedAt(row.node) !== null) throw new Error("Premature instance");
        facts.select(row.node, new Id<InstanceKey>(3));
        const selected = facts.selectedAt(row.node);
        if (selected === null || selected.position !== 3) throw new Error("Missing published instance");
    }
    const value = rows.known.test(rows.expressions, id);
    if (value !== null) return value ? "true" : "false";
    return typeName(headers.types().kind(rows.expressions.at(id).type));
}

export function expression(bytes: owned<InputBytes>): string {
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
    if (reports.hasErrors()) return reports.latestCode().name;
    return check(bindings, reports);
}
