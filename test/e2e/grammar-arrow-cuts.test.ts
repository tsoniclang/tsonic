import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits } from "../reader/client.mjs";
import { check, evaluation, observe } from "../fixtures/consumer.ts";

test("the same admission covers the closure and checked body, without a named entry", () => {
    const text = "export function main():void {const invoke:()=>int32=()=>1; invoke();}";
    const checkAt = (nodes: number, depth: number, work: number) =>
        check(text, new ProjectLimits(1, text.length, nodes, 0, depth, work, 1, evaluation));
    const nodes = 14;
    const local = "const invoke:()=>int32=()=>1;";
    const block = "{" + local + " invoke();}";
    let used = 0;
    for (const [operation, request, site] of [
        ["binding", nodes, text], ["headers", nodes, text], ["bodies", nodes, text],
        ["literal", 1, "1"], ["storage", 1, local], ["flow", 1, local], ["access", 1, "()=>1"],
        ["flow", 1, "invoke()"], ["access", 1, "invoke();"], ["access", 1, "invoke();"],
        ["access", 1, "invoke()"], ["access", 1, "invoke()"], ["access", 1, "invoke"], ["access", 1, "invoke"],
        ["flow", 1, block], ["specialization", 1, local], ["storage", 1, local],
        ["publication", 4, text], ["selection", 1, text], ["publication", nodes, text],
    ] as const) {
        for (let cap = used; cap < used + request; cap++) {
            const result = checkAt(nodes, 1, cap);
            assert.equal(result.kind(), Limited);
            const issue = result.limit();
            const span = issue.site().span();
            if (span === null) assert.fail("Missing charge site");
            assert.equal(text.slice(span.start(), span.end()), site);
            assert.equal(issue.site().operation(), operation);
            assert.deepEqual([issue.dimension(), issue.used(), issue.requested(), issue.ceiling()],
                ["work", used, request, cap]);
            assert.throws(() => result.program());
            assert.throws(() => result.diagnostics());
        }
        used += request;
    }
    for (const [budget, depth, dimension] of [[nodes - 1, 1, "nodes"], [nodes, 0, "depth"]] as const) {
        const result = checkAt(budget, depth, used);
        assert.equal(result.kind(), Limited);
        assert.equal(result.limit().dimension(), dimension);
        assert.throws(() => result.program());
        assert.throws(() => result.diagnostics());
    }
    const accepted = checkAt(nodes, 1, used);
    assert.equal(accepted.kind(), Accepted);
    const { unit, use } = observe(accepted.program());
    assert.equal(unit.nodes().count(), nodes);
    assert.equal(use(unit.nodes().at(9)).kind(), "Closure");
    const literal = use(unit.nodes().at(10));
    assert.equal(literal.kind(), "Numeric");
    assert.equal(literal.literalLow(), 1);
    assert.equal(literal.literalHigh(), 0);
});
