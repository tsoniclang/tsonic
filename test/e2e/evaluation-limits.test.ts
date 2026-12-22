import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, EvaluationLimits, Limited, ProjectLimits, Rejected, type Outcome } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

function run(text: string, steps: number, frames: number, bytes: number) {
    const evaluation = new EvaluationLimits(steps, frames, bytes);
    return check(text + good, new ProjectLimits(1, 1000, 100, 10, 32, 10000, 1, evaluation));
}

function refused(outcome: Outcome, dimension: string, maximum: number, used: number, request: number) {
    assert.equal(outcome.kind(), Limited);
    assert.throws(() => outcome.program());
    assert.throws(() => outcome.diagnostics());
    const refusal = outcome.limit();
    assert.equal(outcome.limit() === refusal, true);
    assert.equal(refusal.kind(), "budget");
    assert.equal(refusal.dimension(), dimension);
    assert.equal(refusal.ceiling(), maximum);
    assert.equal(refusal.used(), used);
    assert.equal(refusal.requested(), request);
    assert.equal(refusal.site().operation(), "constant");
    return refusal.site();
}

test("a project with no evaluation can deny every evaluator resource without denying compilation", () => {
    assert.equal(run("", 0, 0, 0).kind(), Accepted);
    assert.equal(run("const imported=0;", 1, 1, 80).kind(), Accepted);
    refused(run("const first=1;", 0, 0, 0), "evaluationSteps", 0, 0, 1);
    refused(run("const first=1;", 1, 0, 0), "evaluationFrames", 0, 0, 1);
    refused(run("const first=1;", 1, 1, 0), "evaluationBytes", 0, 0, 64);
});

test("a binary expression reuses active frame depth, not operation or storage budget", () => {
    const text = "const sum=1+2;";
    const first = text.indexOf("1");
    const second = text.indexOf("2");
    assert.equal(run(text, 3, 2, 336).kind(), Accepted);
    for (const [steps, start] of [first, first, second].entries()) {
        const site = refused(run(text, steps, 2, 336), "evaluationSteps", steps, steps, 1);
        assert.equal(site.span()?.start(), start);
        assert.equal(site.request()?.span()?.start(), text.indexOf("sum"));
        assert.equal(site.request()?.request(), null);
    }
    refused(run(text, 3, 1, 336), "evaluationFrames", 1, 1, 1);
    for (const [used, request, start] of [
        [0, 64, first], [64, 64, first], [128, 64, second], [192, 128, first], [320, 16, first],
    ] as const) {
        for (let bytes = used; bytes < used + request; bytes += 1) {
            const site = refused(run(text, 3, 2, bytes), "evaluationBytes", bytes, used, request);
            assert.equal(site.span()?.start(), start);
        }
    }
});

test("reached initializers share a single project account and retain exact dependency sites on refusal", () => {
    const text = "const answer = middle; const middle = end; const end = 42;";
    const site = refused(run(text, 3, 2, 240), "evaluationFrames", 2, 2, 1);
    assert.equal(site.span()?.start(), text.indexOf("42"));
    assert.equal(site.request()?.span()?.start(), text.indexOf("end;"));
    assert.equal(site.request()?.request()?.span()?.start(), text.indexOf("middle;"));
    assert.equal(site.request()?.request()?.request()?.span()?.start(), text.indexOf("answer"));
    assert.equal(site.request()?.request()?.request()?.request(), null);
    assert.equal(run(text, 3, 3, 240).kind(), Accepted);
    const last = refused(run(text, 3, 3, 239), "evaluationBytes", 239, 224, 16);
    assert.equal(last.request()?.span()?.start(), text.lastIndexOf("end"));
    const diamond = "const total=base+base;const base=3;";
    assert.equal(run(diamond, 4, 3, 416).kind(), Accepted);
    refused(run(diamond, 3, 3, 416), "evaluationSteps", 3, 3, 1);
});

test("a refused operation never becomes a source fault, a runtime substitute or an ignored unchosen operand", () => {
    const fault = "const bad=1/0;";
    refused(run(fault, 3, 2, 319), "evaluationBytes", 319, 192, 128);
    const failure = run(fault, 3, 2, 320);
    assert.equal(failure.kind(), Rejected);
    assert.equal(failure.diagnostics().at(0).actual(), "ZeroDivisor");
    const cold = "const flag = true || 1 / 0 === 4;";
    assert.equal(run(cold, 2, 2, 144).kind(), Accepted);
    const first = refused(run(cold, 0, 2, 144), "evaluationSteps", 0, 0, 1);
    assert.equal(first.span()?.start(), cold.indexOf("true"));
    const second = refused(run(cold, 1, 2, 144), "evaluationSteps", 1, 1, 1);
    assert.equal(second.span()?.end(), cold.indexOf("true") + 4);
    assert.equal(run("const bad=true || (false && 1);", 0, 0, 0).kind(), Rejected);
});
