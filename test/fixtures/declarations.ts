import assert from "node:assert/strict";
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

export function bound(text: string, diagnostics = 0xffff_ffff) {
    const { syntax, reports } = parsed(text, diagnostics);
    const bindings = bindProject(syntax, reports);
    if (bindings === null) assert.fail("Unexpected stop during binding");
    return { syntax, reports, bindings };
}

export function resolved(text: string, diagnostics = 0xffff_ffff) {
    const { syntax, reports, bindings } = bound(text, diagnostics);
    const headers = resolveHeaders(syntax, bindings, reports);
    if (headers === null) assert.fail("Unexpected stop during header resolution");
    return { syntax, reports, bindings, headers };
}
