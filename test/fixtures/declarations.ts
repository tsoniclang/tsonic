import {
    Closure, ModulePaths, Problems, Reports, type SourceProject, Uint32Vector, admit,
    bindProject, parseModule, resolveHeaders, selectRoots,
} from "../owners/client.mjs";
import assert from "node:assert/strict";
import { projectOf, root } from "./project.ts";
import { reportsFor, syntaxFor, unitOf } from "./unit.ts";

export function parsed(text: string, diagnostics = 0xffff_ffff, position = 0) {
    const unit = unitOf(text, position);
    const reports = reportsFor(unit, 0xffff_ffff, diagnostics);
    const parsedFile = parseModule(unit, reports);
    if (parsedFile === null) assert.fail("Unexpected stop during parse");
    const syntax = syntaxFor(parsedFile);
    return { syntax, reports };
}

export function entry(text: string) {
    return { key: root(), bytes: text, logical: "entry.ts", diagnostic: "src/entry.ts" };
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
    const discovery = discovered(projectOf(root(), [entry(text)], { modules: 1, diagnostics }));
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
