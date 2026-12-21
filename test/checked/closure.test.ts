import assert from "node:assert/strict";
import { test } from "node:test";
import { checkBodies } from "../../dist/check/bodies.js";
import { BodyBuilder } from "../../dist/check/contexts.js";
import { finish } from "../../dist/checked/finalize.js";
import { References } from "../../dist/checked/references.js";
import { Choice } from "../../dist/platform/choice.js";
import { resolved } from "../fixtures/declarations.ts";

test("a body builder transfers its stores only once and cannot append after closure", () => {
    const { syntax, bindings, headers, reports } = resolved("export function main(): void {}");
    const builder = new BodyBuilder(syntax.count(), bindings);
    const closed = builder.finish(reports);
    assert.throws(() => builder.finish(reports), /Closed bodies/);
    const bodies = checkBodies(syntax, bindings, headers, reports);
    if (bodies === null) assert.fail("Unexpected body limit");
    const main = bindings.declarationAt(0);
    const selected = bodies.entryFor(main);
    if (selected === null) assert.fail("Expected entry");
    const body = bodies.entry(selected);
    assert.throws(() => builder.begin(syntax, main, body.functionNode(),
        headers.annotation(main), body.body(), syntax.count()), /Closed bodies/);
    assert.ok(closed);
    assert.equal(closed.count(), 0);
});

test("only positions belonging to the actual syntax table are admitted", () => {
    const { syntax } = resolved("export function main(): void {}");
    const refs = new References();
    const count = syntax.count();
    assert.equal(count, 5);
    assert.equal(refs.validate("node", refs.issue("node", 4), count).value(), 4);
    assert.equal(refs.validate("node", refs.issue("node", 5), count).issue().code(), "REF03");
    assert.equal(refs.validate("node", new References().issue("node", 5), count).issue().code(), "REF02");
});

test("recovered headers and body errors cannot reach a completed checked program", () => {
    for (const prefix of ["function broken(): void; ", "function broken(): boolean {} "]) {
        const { closure, syntax, bindings, headers, reports } = resolved(prefix + "export function main(): void {}");
        const bodies = checkBodies(syntax, bindings, headers, reports);
        if (bodies === null) assert.fail("Unexpected body limit");
        assert.equal(reports.errorCount(), 1);
        const main = bindings.declarationAt(bindings.count() - 1);
        assert.throws(() => finish(closure, bindings, headers, bodies, Choice.left(main)), /Unclosed module/);
    }
});
