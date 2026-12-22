import { Uint32Vector } from "../../dist/platform/uint32-vector.js";
import assert from "node:assert/strict";
import { Closure } from "../../dist/binding/closure.js";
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
    const prelude = input.prelude;
    const positions = new Uint32Vector(input.rootCount());
    const closure = new Closure();
    const syntax = closure.discover(input, roots, paths, positions, reports);
    assert.ok(syntax);
    return { closure, syntax, positions, prelude, reports };
}

export function bound(text: string, diagnostics = 0xffff_ffff) {
    const limits = new ProjectLimits(1, 0xffff_ffff, 0xffff_ffff, diagnostics, 128, 0xffff_ffff, 0xffff_ffff, evaluation);
    const project = new SourceProject(ProjectRoot.application(root()), [source(text)], [], limits, true);
    const discovery = discovered(project);
    const bindings = bindProject(discovery.syntax, discovery.closure, discovery.prelude, discovery.reports);
    if (bindings === null) assert.fail("Unexpected stop during binding");
    return { ...discovery, syntax: bindings.syntax(), bindings };
}

export function resolved(text: string, diagnostics = 0xffff_ffff) {
    const result = bound(text, diagnostics);
    const headers = resolveHeaders(result.bindings, result.reports);
    if (headers === null) assert.fail("Unexpected stop during header resolution");
    return { ...result, headers };
}
