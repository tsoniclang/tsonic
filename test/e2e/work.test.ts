import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits } from "../reader/client.mjs";
import { evaluation, check, good } from "../fixtures/consumer.ts";

function sweep(text: string, nodes: number, trace: [string, number, string][]) {
    const input = (work: number) => check(text, new ProjectLimits(1, text.length, nodes, 0, 0, work, 0xffff_ffff, evaluation));
    let used = 0;
    for (const [operation, request, site] of trace) {
        for (let cap = used; cap < used + request; cap++) {
            const outcome = input(cap);
            assert.equal(outcome.kind(), Limited, "cap " + cap);
            const issue = outcome.limit();
            const span = issue.site().span();
            if (span === null) assert.fail("Missing charge site");
            assert.equal(text.slice(span.start(), span.end()), site);
            assert.equal(issue.site().operation(), operation);
            assert.deepEqual([issue.dimension(), issue.used(), issue.requested(), issue.ceiling()],
                ["work", used, request, cap]);
            assert.throws(() => outcome.program());
        }
        used += request;
    }
    assert.equal(input(used).kind(), Accepted);
    return used;
}

test("all four source passes and selection are charged before their work, including publication", () => {
    assert.equal(sweep(good, 5, [
        ["binding", 5, good], ["headers", 5, good], ["bodies", 5, good],
        ["publication", 2, good], ["selection", 1, good], ["publication", 5, good],
    ]), 23);
});

test("a short alias can expand many alternatives: charge the dependency, copied range and actual sort widths", () => {
    const text = "type Choice = string | boolean;type Input = Choice | null;" + good;
    const first = "string | boolean";
    const second = "Choice | null";
    assert.equal(sweep(text, 15, [
        ["binding", 15, text], ["headers", 15, text], ["dependency", 1, "Choice"],
        ["alternatives", 2, first], ["ordering", 2, first],
        ["alternatives", 2, second], ["alternatives", 2, second],
        ["ordering", 3, second], ["ordering", 3, second],
        ["bodies", 15, text], ["publication", 7, "type Choice = string | boolean;"],
        ["selection", 1, text], ["publication", 15, text],
    ]), 83);
});
