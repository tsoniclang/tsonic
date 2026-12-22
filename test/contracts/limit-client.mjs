import assert from "node:assert/strict";
import {
    Accepted, checkSource, EvaluationLimits, Limited, ModuleKey, ProjectLimits,
    ProjectRoot, Rejected, SourceInput, SourceProject,
} from "../reader/client.mjs";

const reverse = process.argv[2] === "reverse";
const root = new ModuleKey("app", "root");
const entry = "export function main(): void {}";
const valid = `
    const result = sum(4);
    function sum(n: int32): int32 {
        if (n === 0) return 0;
        return checked(n + sum(n - 1));
    }
` + entry;
const dimensions = [
    "modules", "bytes", "nodes", "diagnostics", "depth", "work", "instances",
    "evaluationSteps", "evaluationFrames", "evaluationBytes",
];

function build(text, dimension, cap) {
    const value = name => name === dimension ? cap : 1_000_000;
    const evaluation = new EvaluationLimits(value("evaluationSteps"), value("evaluationFrames"), value("evaluationBytes"));
    const limits = new ProjectLimits(value("modules"), value("bytes"), value("nodes"), value("diagnostics"),
        value("depth"), value("work"), value("instances"), evaluation);
    const file = new SourceInput(root, "root.ts", "root.ts", new TextEncoder().encode(text));
    return checkSource(new SourceProject(ProjectRoot.application(root), [file], [], limits));
}

function stopped(outcome, dimension, cap) {
    assert.equal(outcome.kind(), Limited, dimension + " " + cap);
    if (reverse) assert.throws(() => outcome.program());
    assert.throws(() => outcome.diagnostics());
    if (!reverse) assert.throws(() => outcome.program());
    const refusal = outcome.limit();
    assert.equal(refusal.dimension(), dimension);
    assert.equal(refusal.ceiling(), cap);
    assert.ok(refusal.used() <= cap && refusal.used() + refusal.requested() > cap);
    const chain = [];
    for (let site = refusal.site(); site; site = site.request()) {
        const span = site.span();
        chain.push([site.operation(), site.key()?.module(), span?.start(), span?.end()]);
    }
    assert.ok(chain.length > 0);
    return [cap, refusal.used(), refusal.requested(), chain];
}

function threshold(dimension) {
    const bad = dimension === "diagnostics";
    const text = bad ? "function bad(): int32 { return false; } function wrong(): boolean { return 1; }" + entry : valid;
    const expected = bad ? Rejected : Accepted;
    // Find the transition using only publication vs refusal, then observe
    // the exact unpaid operation at the transition and two earlier cuts.
    let low = 0;
    let high = 1;
    while (build(text, dimension, high).kind() === Limited) {
        low = high;
        high *= 2;
        assert.ok(high <= 1_000_000, dimension);
    }
    while (high - low > 1) {
        const mid = Math.floor((low + high) / 2);
        if (build(text, dimension, mid).kind() === Limited) low = mid;
        else high = mid;
    }
    const result = build(text, dimension, high);
    assert.equal(result.kind(), expected, dimension);
    const sites = [];
    if (bad) {
        const issues = result.diagnostics();
        const slots = Array.from({ length: issues.count() }, (_, i) => i);
        if (reverse) slots.reverse();
        for (const i of slots) sites[i] = [issues.at(i).code(), issues.at(i).span().start()];
        assert.ok(sites.length > 0);
        assert.throws(() => result.program());
    } else {
        const program = result.program();
        const unit = program.source(program.root().module()).value();
        const node = unit.node(unit.root()).value().children().at(0);
        const value = program.use(node, program.contexts(node).value().at(0)).value().constant();
        assert.equal(value.low(), 10);
    }
    const cuts = new Set([high - 1, Math.floor(high / 2), 0]);
    return [dimension, high, sites, [...cuts].map(cap => stopped(build(text, dimension, cap), dimension, cap))];
}

const rows = (reverse ? dimensions.slice().reverse() : dimensions).map(threshold);
if (reverse) rows.reverse();
console.log(JSON.stringify(rows));
