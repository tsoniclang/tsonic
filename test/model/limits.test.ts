import assert from "node:assert/strict";
import { test } from "node:test";
import { Problems } from "../../dist/model/admission.js";
import { budgetBytes, budgetDiagnostics, budgetModules, budgetNodes, chargeDecode, chargeFunction,
    chargeInventory, chargeModule } from "../../dist/model/charges.js";
import { issueSYN03 } from "../../dist/model/codes.js";
import { Charge, Counter } from "../../dist/model/limits.js";
import { ModuleKey, ProjectLimits } from "../../dist/model/project.js";
import { Span } from "../../dist/model/span.js";
import { rightValue } from "../../dist/platform/choice.js";
import { evaluation } from "../fixtures/consumer.ts";
import { reportsFor, unitOf } from "../fixtures/unit.ts";

const key = new ModuleKey("pkg", "mod");
const zero = new Span(key, 0, 0);
const declaration = new Span(key, 0, 8);
const inventory = () => Charge.at(null, null, chargeInventory, null, 0);
const decode = () => Charge.at(key, null, chargeDecode, null, 0);
const moduleSite = () => Charge.at(key, zero, chargeModule.syntax, null, 0);
const functionSite = () => Charge.at(key, declaration, chargeFunction.syntax, null, 0);
const diagnostic = () => Charge.diagnostic(issueSYN03, declaration);

function admission(bytes: number): Problems {
    const problems = new Problems();
    const limits = new ProjectLimits(1, bytes, 0, 0, 1, 1, 0, evaluation);
    assert.equal(problems.admitModules(limits, 1), true);
    return problems;
}

test("all four dimensions reach their exact ceiling", () => {
    for (const { dimension, name, ceiling, site, operation } of [
        { dimension: budgetModules, name: "modules", ceiling: 2, site: inventory, operation: "inventory" },
        { dimension: budgetBytes, name: "bytes", ceiling: 5, site: decode, operation: "decode" },
        { dimension: budgetNodes, name: "nodes", ceiling: 8, site: moduleSite, operation: "module" },
        { dimension: budgetDiagnostics, name: "diagnostics", ceiling: 3, site: diagnostic, operation: "SYN03" },
    ]) {
        const counter = new Counter(dimension, ceiling);
        assert.equal(counter.used(), 0);
        assert.equal(counter.remaining(), ceiling);
        assert.equal(counter.admit(ceiling, site()), null);
        assert.equal(counter.used(), ceiling);
        assert.equal(counter.remaining(), 0);
        const charge = site();
        const issue = counter.admit(1, charge);
        assert.ok(issue);
        assert.equal(counter.used(), ceiling);
        assert.equal(issue.kind(), "budget");
        assert.equal(issue.dimension(), name);
        assert.equal(issue.used(), ceiling);
        assert.equal(issue.requested(), 1);
        assert.equal(issue.ceiling(), ceiling);
        assert.equal(issue.site().operation(), operation);
        assert.deepEqual(issue.site().span(), charge.span);
        assert.equal(issue.site().key(), charge.key);
    }
});

test("refusal at the remaining boundary is sticky for smaller retries", () => {
    const exact = new Counter(budgetNodes, 10);
    assert.equal(exact.admit(7, moduleSite()), null);
    assert.equal(exact.admit(3, moduleSite()), null);
    assert.equal(exact.used(), 10);
    assert.equal(exact.remaining(), 0);

    const unit = unitOf("function f() {}");
    const site = new Span(unit.key(), 0, 0);
    const reports = reportsFor(unit, 10);
    assert.equal(reports.admitNodes(chargeModule, 7, site), true);
    assert.equal(reports.admitNodes(chargeFunction, 4, site), false);
    assert.equal(reports.admitNodes(chargeModule, 3, site), false);
    assert.equal(reports.admitNodes(chargeModule, 0, site), false);
    assert.equal(reports.nodeCount(), 7);
    assert.equal(reports.stopped(), true);
    const issue = reports.limit();
    assert.equal(issue.kind(), "budget");
    assert.equal(issue.used(), 7);
    assert.equal(issue.requested(), 4);
    assert.equal(issue.ceiling(), 10);
    assert.equal(issue.site().operation(), "function");
});

test("uint32 maximum refuses overflow without wrapping", () => {
    const counter = new Counter(budgetBytes, 0xffff_ffff);
    assert.equal(counter.admit(0xffff_fffe, decode()), null);
    assert.equal(counter.remaining(), 1);
    const issue = counter.admit(2, decode());
    assert.ok(issue);
    assert.equal(counter.used(), 0xffff_fffe);
    assert.equal(counter.remaining(), 1);
    assert.equal(issue.kind(), "budget");
    assert.equal(issue.used(), 0xffff_fffe);
    assert.equal(issue.requested(), 2);
    assert.equal(issue.ceiling(), 0xffff_ffff);
    assert.equal(issue.site().operation(), "decode");
});

test("zero cost fits at an exact ceiling", () => {
    const counter = new Counter(budgetDiagnostics, 3);
    assert.equal(counter.admit(3, diagnostic()), null);
    assert.equal(counter.admit(0, diagnostic()), null);
    assert.equal(counter.used(), 3);
    assert.equal(counter.remaining(), 0);
    assert.equal(counter.admit(1, diagnostic())?.kind(), "budget");
});

test("physical capacity failure stops before budget is exhausted", () => {
    const counter = new Counter(budgetNodes, 100);
    assert.equal(counter.admit(10, functionSite()), null);
    const issue = counter.capacity(25, functionSite());
    assert.equal(counter.used(), 10);
    assert.equal(counter.remaining(), 90);
    assert.equal(issue.kind(), "capacity");
    assert.equal(issue.dimension(), "nodes");
    assert.equal(issue.used(), 10);
    assert.equal(issue.requested(), 25);
    assert.equal(issue.ceiling(), 100);
    assert.equal(issue.site().key(), key);
    assert.deepEqual(issue.site().span(), declaration);
    assert.equal(issue.site().operation(), "function");
});

test("capacity refusal remains sticky across later requests", () => {
    const problems = admission(40);
    assert.equal(problems.admitBytes(key, 5), 5);
    assert.equal(problems.capacity(key, 20), null);
    assert.equal(problems.stopped(), true);
    assert.equal(problems.admitBytes(key, 1), null);
    assert.equal(problems.capacity(key, 1), null);
    assert.equal(problems.remainingBytes(), 35);
    const issue = rightValue(problems.issue());
    assert.equal(issue.kind(), "capacity");
    assert.equal(issue.used(), 5);
    assert.equal(issue.requested(), 20);
});

test("invalid unsigned values are rejected before work", () => {
    const counter = new Counter(budgetNodes, 50);
    for (const invalid of [-1, 1.5, 0x1_0000_0000, Number.NaN, Number.POSITIVE_INFINITY]) {
        assert.throws(() => new Counter(budgetNodes, invalid), RangeError);
        assert.throws(() => counter.admit(invalid, moduleSite()), RangeError);
        assert.throws(() => counter.capacity(invalid, moduleSite()), RangeError);
    }
    assert.throws(() => new Problems().issue(), /No project refusal/);
    assert.equal(counter.used(), 0);
    assert.equal(counter.remaining(), 50);
    assert.equal(counter.admit(2, moduleSite()), null);
    assert.equal(counter.used(), 2);
});

test("stopped admission ignores invalid unsigned retries", () => {
    const problems = admission(5);
    assert.equal(problems.admitBytes(key, 5), 5);
    assert.equal(problems.admitBytes(key, 1), null);
    assert.equal(problems.admitBytes(key, -1), null);
    assert.equal(problems.admitBytes(key, 1.5), null);
    assert.equal(problems.capacity(key, 0x1_0000_0000), null);
    assert.equal(problems.remainingBytes(), 0);
    const issue = rightValue(problems.issue());
    assert.equal(issue.kind(), "budget");
    assert.equal(issue.used(), 5);
    assert.equal(issue.requested(), 1);
});

test("a whole function is admitted atomically before the next token", () => {
    const unit = unitOf("export function main(): void {}");
    const site = new Span(unit.key(), 0, 31);
    for (let ceiling = 1; ceiling <= 5; ceiling++) {
        const reports = reportsFor(unit, ceiling);
        assert.equal(reports.admitNodes(chargeModule, 1, site), true);
        assert.equal(reports.admitNodes(chargeFunction, 4, site), ceiling === 5);
        assert.equal(reports.nodeCount(), ceiling === 5 ? 5 : 1);
        if (ceiling === 5) continue;
        assert.equal(reports.admitNodes(chargeModule, 0, site), false);
        const first = reports.limit();
        assert.deepEqual(first.site().span(), site);
        assert.equal(first.site().operation(), "function");
        assert.equal(first.used(), 1);
        assert.equal(first.requested(), 4);
    }
});
