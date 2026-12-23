import {
    Closure, type SourceProject, Uint32Vector, bindProject, parseModule, resolveHeaders,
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
    const { prelude } = project.input;
    const progress = project.finish();
    if (progress === null || progress.reports === null) assert.fail("The input is not valid");
    const { collection: { admitted, discovery }, reports } = progress;
    const positions = new Uint32Vector(admitted.roots.count());
    const closure = new Closure();
    const syntax = discovery.close(admitted.catalog, admitted.paths, positions, closure, reports);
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
