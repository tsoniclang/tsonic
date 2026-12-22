import assert from "node:assert/strict";
import { test } from "node:test";
import { checkBodies } from "../../dist/check/bodies.js";
import { Accepted, checkSource, ProjectRoot, Rejected, SourceInput, SourceProject } from "@tsonic/host";
import { finish } from "../../dist/checked/finalize.js";
import { References, validate } from "../../dist/checked/references.js";
import { leftValue, rightValue } from "../../dist/platform/choice.js";
import { issueCredential } from "../../dist/platform/identity.js";
import { check, generous, good, root } from "../fixtures/consumer.ts";
import { resolved } from "../fixtures/declarations.ts";

test("finishing transfers ownership and prevents a second use of the builder", () => {
    const prefix = `class Builder {
        finish(this: owned<Builder>): void {}
        append(): void {}
    }
    export function main(): void {
        const builder = new Builder();
        move(builder).finish();`;
    assert.equal(check(prefix + "}").kind(), Accepted);
    for (const retry of ["move(builder).finish();", "builder.append();"]) {
        const result = check(prefix + retry + "}");
        assert.equal(result.kind(), Rejected);
        assert.equal(result.diagnostics().at(0).code(), "LOCAL01");
        assert.throws(() => result.program());
    }
});

test("published checked bodies survive changes to the original source buffer", () => {
    const bytes = new TextEncoder().encode(good);
    const input = new SourceInput(root(), "entry.ts", "src/entry.ts", bytes);
    const project = new SourceProject(ProjectRoot.application(root()), [input], [], generous);
    const program = checkSource(project).program();
    const entry = program.root().entry();
    const body = program.entry(entry).value().body();
    bytes.fill(0);
    assert.ok(program.entry(entry).value().body().same(body));
    const other = check(good).program();
    assert.equal(other.entry(entry).issue().code(), "REF02");
});

test("only positions belonging to the actual syntax table are admitted", () => {
    const { syntax } = resolved("export function main(): void {}");
    const refs = new References();
    const count = syntax.count();
    assert.equal(count, 5);
    assert.equal(leftValue(validate(refs.node, issueCredential(refs.node, 4), count)), 4);
    assert.equal(rightValue(validate(refs.node, issueCredential(refs.node, 5), count)).code(), "REF03");
    assert.equal(rightValue(validate(refs.node, issueCredential(new References().node, 5), count)).code(), "REF02");
});

test("recovered headers and body errors cannot reach a completed checked program", () => {
    for (const prefix of ["function broken(): void; ", "function broken(): boolean {} "]) {
        const { positions, syntax, bindings, headers, reports } = resolved(prefix + "export function main(): void {}");
        const bodies = checkBodies(syntax, bindings, headers, reports);
        if (bodies === null) assert.fail("Unexpected body limit");
        assert.equal(reports.errorCount(), 1);
        const main = bindings.declarationAt(bindings.count() - 1);
        assert.throws(() => finish(positions, bindings, headers, bodies, main), /Unclosed module/);
    }
});
