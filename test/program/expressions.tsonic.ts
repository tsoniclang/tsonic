import { Uint32Vector } from "../../src/base/uint32-vector.js";
import { Problems } from "../../src/diagnostics/admission.js";
import { Reports } from "../../src/diagnostics/reports.js";
import { addModule, addRoot, createProject, limitAnalysis, limitEvaluation, limitSource } from "../../src/index.js";
import { Closure } from "../../src/names/closure.js";
import { selectRoots } from "../../src/names/modules.js";
import { ModulePaths } from "../../src/names/paths.js";
import { type Bindings, bindProject } from "../../src/names/scopes.js";
import { Error, is, move, type mut, type owned } from "../../src/platform/core.js";
import type { InputBytes } from "../../src/platform/input.js";
import { admit } from "../../src/project/input.js";
import { resolveHeaders } from "../../src/signatures/headers.js";
import { Routine } from "../../src/syntax/declaration.js";
import { Return } from "../../src/syntax/statement.js";
import { typeName } from "../../src/types/type-names.js";
import { TypedRows } from "../../src/typing/body.js";
import { Context, preparePrimitives } from "../../src/typing/context.js";
import { Request } from "../../src/typing/operands.js";
import { checkExpression } from "../../src/typing/spine.js";

// Check the first return of the last routine so the preceding declarations are available to calls.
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
    const node = bindings.definition(declaration);
    const data = syntax.production(node);
    if (!is<Routine>(data) || data.body === null) throw new Error("Missing function");
    const statement = syntax.child(data.body.of(node), 0);
    const returned = syntax.production(statement);
    if (!is<Return>(returned) || returned.value === null) throw new Error("Missing return value");
    const result = headers.bodyResult(declaration);
    if (result === null) throw new Error("No result");
    const context = new Context(bindings, headers, declaration, result);
    let rows = new TypedRows();
    const id = checkExpression(context, rows, new Request(returned.value.of(statement), result, false), reports);
    if (id === null) throw new Error("Stopped during typing");
    if (reports.hasErrors()) return reports.latestCode().name;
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
