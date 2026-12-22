import { type Completion } from "../../dist/check/scope-exits.js";
import { exitReturn } from "../../dist/check/control.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkBodies } from "../../dist/check/bodies.js";
import { scopeExits } from "../fixtures/exits.ts";
import { resolved } from "../fixtures/declarations.ts";

test("exhaustive four-leaf branches agree with enumerating every reachable normal predecessor", () => {
    const arms = ["{}", "value=1;", "return 0;"];
    let total = 0;
    for (const first of arms) for (const second of arms) for (const third of arms) for (const fourth of arms) {
        total += 1;
        const leaves = [first, second, third, fourth];
        const input = "function read(flag:boolean,a:boolean,b:boolean):int32{let value:int32;" +
            "if(flag){if(a)" + first + "else " + second + "}else{if(b)" + third + "else " + fourth + "}" +
            "return value;}";
        const { syntax, bindings, headers, reports } = resolved(input);
        assert.equal(reports.errorCount(), 0, input);
        const bodies = checkBodies(syntax, bindings, headers, reports);
        assert.ok(bodies);
        const exits = leaves.filter(leaf => leaf === "return 0;").length;
        const selected = bodies.entryFor(bindings.declarationAt(0));
        if (leaves.includes("{}")) {
            assert.equal(selected, null, input);
            assert.equal(reports.errorCount(), 1, input);
            assert.equal(reports.rejection(syntax).at(0).code(), "LOCAL01", input);
        } else {
            assert.equal(reports.errorCount(), 0, input);
            assert.ok(selected);
            const scope = bindings.blockScope(bodies.entry(selected).declaration());
            const range = scopeExits(bodies, bodies.contextOf(selected), scope);
            assert.ok(range);
            assert.equal(range.length, exits === 4 ? 4 : exits + 1, input);
            for (let index = 0; index < range.length; index += 1) {
                const completion: Completion | undefined = range[index];
                assert.ok(completion);
                assert.equal(completion.kind, exitReturn);
                const span = syntax.span(completion.source);
                assert.equal(input.slice(span.start(), span.end()), index === exits ? "return value;" : "return 0;");
            }
        }
    }
    assert.equal(total, 81);
});
