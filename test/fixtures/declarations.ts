import assert from "node:assert/strict";
import { discover } from "../../dist/binding/closure.js";
import { selectRoots } from "../../dist/binding/modules.js";
import { ModulePaths } from "../../dist/binding/paths.js";
import { Problems } from "../../dist/model/admission.js";
import { Reports } from "../../dist/model/issues.js";
import { ProjectLimits } from "../../dist/model/project.js";
import { admit } from "../../dist/project/input.js";
import { ProjectRoot, SourceProject } from "../../dist/project/input-data.js";
import { evaluation, root, source } from "./consumer.ts";
import { bindProject } from "../../dist/binding/scopes.js";
import { resolveHeaders } from "../../dist/signatures/headers.js";
import { parseModule } from "../../dist/syntax/declarations.js";
import { reportsFor, syntaxFor, unitOf } from "./unit.ts";

export function parsed(text: string, diagnostics = 0xffff_ffff, position = 0) {
    const unit = unitOf(text, position);
    const reports = reportsFor(unit, 0xffff_ffff, diagnostics);
    const parsedFile = parseModule(unit, reports);
    if (parsedFile === null) assert.fail("Unexpected stop during parse");
    const syntax = syntaxFor(parsedFile);
    return { syntax, reports };
}

export function discovered(project: SourceProject) {
    const issues = new Problems();
    const input = admit(project, issues);
    assert.ok(input);
    const roots = selectRoots(input, issues);
    assert.ok(roots);
    const paths = ModulePaths.create(input, issues);
    assert.ok(paths);
    const reports = new Reports(input.limits(), issues.takeWork());
    const closure = discover(input, roots, paths, reports);
    assert.ok(closure);
    return { closure, syntax: closure.syntax, reports };
}

export function bound(text: string, diagnostics = 0xffff_ffff) {
    const limits = new ProjectLimits(1, 0xffff_ffff, 0xffff_ffff, diagnostics, 128, 0xffff_ffff, 0xffff_ffff, evaluation);
    const project = new SourceProject(ProjectRoot.application(root()), [source(text)], [], limits);
    const { closure, syntax, reports } = discovered(project);
    const bindings = bindProject(closure, reports);
    if (bindings === null) assert.fail("Unexpected stop during binding");
    return { closure, syntax, reports, bindings };
}

export function resolved(text: string, diagnostics = 0xffff_ffff) {
    const { closure, syntax, reports, bindings } = bound(text, diagnostics);
    const headers = resolveHeaders(syntax, bindings, reports);
    if (headers === null) assert.fail("Unexpected stop during header resolution");
    return { closure, syntax, reports, bindings, headers };
}
