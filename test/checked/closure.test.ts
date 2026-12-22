import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, ProjectRoot, Rejected, SourceInput, SourceProject } from "../reader/client.mjs";
import { check, generous, good, root } from "../fixtures/consumer.ts";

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
