import {
    Catalog,
    Charge,
    Counter,
    Extents,
    MadePlaces,
    MadeTexts,
    ModuleKey,
    Problems,
    budgetBytes,
    budgetDiagnostics,
    budgetModules,
    budgetNodes,
    chargeFunction,
    chargeModule,
    issueSYN03,
    newSpan,
} from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { limitsOf } from "../fixtures/project.ts";
import { reportsFor, unitOf } from "../fixtures/unit.ts";

const key = new ModuleKey("pkg", "mod", 0);
const zero = newSpan(key, 0, 0);
const declaration = newSpan(key, 0, 8);
const inventory = () => Charge.inventory();
const decode = () => Charge.decode(key);
const moduleSite = () => Charge.at(zero, chargeModule);
const functionSite = () => Charge.at(declaration, chargeFunction);
const diagnostic = () => Charge.diagnostic(issueSYN03, declaration);

function admission(bytes: number): Problems {
    const problems = new Problems();
    problems.begin(limitsOf({ modules: 1, bytes }));
    assert.equal(problems.admitModules(1), true);
    return problems;
}

test("all four dimensions reach their exact ceiling", () => {
    for (const { dimension, name, ceiling, site, operation, span, source } of [
        {
            dimension: budgetModules,
            name: "modules",
            ceiling: 2,
            site: inventory,
            operation: "inventory",
            span: null,
            source: null,
        },
        {
            dimension: budgetBytes,
            name: "bytes",
            ceiling: 5,
            site: decode,
            operation: "decode",
            span: null,
            source: key,
        },
        {
            dimension: budgetNodes,
            name: "nodes",
            ceiling: 8,
            site: moduleSite,
            operation: "module",
            span: zero,
            source: key,
        },
        {
            dimension: budgetDiagnostics,
            name: "diagnostics",
            ceiling: 3,
            site: diagnostic,
            operation: "SYN03",
            span: declaration,
            source: key,
        },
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
        assert.equal(issue.reason, "budget");
        assert.equal(issue.usage.dimension.name, name);
        assert.equal(issue.usage.used, ceiling);
        assert.equal(issue.requested, 1n);
        assert.equal(issue.usage.ceiling, ceiling);
        assert.equal(issue.charge.operation(), operation);
        assert.deepEqual(
            issue.charge.shown(null, new MadePlaces(new MadeTexts()), new Extents(new Catalog())).extent(0)?.start,
            span?.start(),
        );
        assert.equal(issue.charge.key(0), source);
    }
});

test("refusal at the remaining boundary is sticky for smaller retries", () => {
    const exact = new Counter(budgetNodes, 10);
    assert.equal(exact.admit(7, moduleSite()), null);
    assert.equal(exact.admit(3, moduleSite()), null);
    assert.equal(exact.used(), 10);
    assert.equal(exact.remaining(), 0);

    const unit = unitOf("function f() {}");
    const site = newSpan(unit.key(), 0, 0);
    const reports = reportsFor(unit, 10);
    assert.equal(reports.admitNodes(chargeModule, 7, site), true);
    assert.equal(reports.admitNodes(chargeFunction, 4, site), false);
    assert.equal(reports.admitNodes(chargeModule, 3, site), false);
    assert.equal(reports.admitNodes(chargeModule, 0, site), false);
    assert.equal(reports.nodeCount(), 7);
    assert.equal(reports.stopped(), true);
    const issue = reports.limit(new Catalog());
    assert.equal(issue.reason, "budget");
    assert.equal(issue.usage.used, 7);
    assert.equal(issue.requested, 4n);
    assert.equal(issue.usage.ceiling, 10);
    assert.equal(issue.charge.operation(), "function");
});

test("uint32 maximum refuses overflow without wrapping", () => {
    const counter = new Counter(budgetBytes, 0xffff_ffff);
    assert.equal(counter.admit(0xffff_fffe, decode()), null);
    assert.equal(counter.remaining(), 1);
    const issue = counter.admit(2, decode());
    assert.ok(issue);
    assert.equal(counter.used(), 0xffff_fffe);
    assert.equal(counter.remaining(), 1);
    assert.equal(issue.reason, "budget");
    assert.equal(issue.usage.used, 0xffff_fffe);
    assert.equal(issue.requested, 2n);
    assert.equal(issue.usage.ceiling, 0xffff_ffff);
    assert.equal(issue.charge.operation(), "decode");
});

test("zero cost fits at an exact ceiling", () => {
    const counter = new Counter(budgetDiagnostics, 3);
    assert.equal(counter.admit(3, diagnostic()), null);
    assert.equal(counter.admit(0, diagnostic()), null);
    assert.equal(counter.used(), 3);
    assert.equal(counter.remaining(), 0);
    assert.equal(counter.admit(1, diagnostic())?.reason, "budget");
});

test("physical capacity failure stops before budget is exhausted", () => {
    const counter = new Counter(budgetNodes, 100);
    assert.equal(counter.admit(10, functionSite()), null);
    const issue = counter.capacity(25, functionSite());
    assert.equal(counter.used(), 10);
    assert.equal(counter.remaining(), 90);
    assert.equal(issue.reason, "capacity");
    assert.equal(issue.usage.dimension.name, "nodes");
    assert.equal(issue.usage.used, 10);
    assert.equal(issue.requested, 25n);
    assert.equal(issue.usage.ceiling, 100);
    assert.equal(issue.charge.key(0), key);
    assert.deepEqual(
        issue.charge.shown(null, new MadePlaces(new MadeTexts()), new Extents(new Catalog())).extent(0)?.start,
        declaration?.start(),
    );
    assert.equal(issue.charge.operation(), "function");
});

test("capacity refusal remains sticky across later requests", () => {
    const problems = admission(40);
    assert.equal(problems.admitBytes(key, 5n), 5);
    assert.equal(problems.capacity(key, 20), null);
    assert.equal(problems.stopped(), true);
    assert.equal(problems.admitBytes(key, 1n), null);
    assert.equal(problems.capacity(key, 1), null);
    assert.equal(problems.remainingBytes(), 35);
    const issue = problems.issue().limit;
    if (issue === null) {
        assert.fail("no limit was reached");
    }
    assert.equal(issue.reason, "capacity");
    assert.equal(issue.usage.used, 5);
    assert.equal(issue.requested, 20n);
});

test("a counter starts at zero and adds what it admits", () => {
    const counter = new Counter(budgetNodes, 50);
    assert.throws(() => new Problems().issue(), /No project refusal/);
    assert.equal(counter.used(), 0);
    assert.equal(counter.remaining(), 50);
    assert.equal(counter.admit(2, moduleSite()), null);
    assert.equal(counter.used(), 2);
});

test("stopped admission ignores invalid unsigned retries", () => {
    const problems = admission(5);
    assert.equal(problems.admitBytes(key, 5n), 5);
    assert.equal(problems.admitBytes(key, 1n), null);
    assert.equal(problems.admitBytes(key, -1n), null);
    assert.equal(Reflect.apply(problems.admitBytes, problems, [key, 1.5]), null);
    assert.equal(problems.capacity(key, 0x1_0000_0000), null);
    assert.equal(problems.remainingBytes(), 0);
    const issue = problems.issue().limit;
    if (issue === null) {
        assert.fail("no limit was reached");
    }
    assert.equal(issue.reason, "budget");
    assert.equal(issue.usage.used, 5);
    assert.equal(issue.requested, 1n);
});

test("a whole function is admitted atomically before the next token", () => {
    const unit = unitOf("export function main(): void {}");
    const site = newSpan(unit.key(), 0, 31);
    for (let ceiling = 1; ceiling <= 5; ceiling++) {
        const reports = reportsFor(unit, ceiling);
        assert.equal(reports.admitNodes(chargeModule, 1, site), true);
        assert.equal(reports.admitNodes(chargeFunction, 4, site), ceiling === 5);
        assert.equal(reports.nodeCount(), ceiling === 5 ? 5 : 1);
        if (ceiling === 5) {
            continue;
        }
        assert.equal(reports.admitNodes(chargeModule, 0, site), false);
        const first = reports.limit(new Catalog());
        assert.equal(first.charge.extent(0)?.end, 31);
        assert.equal(first.charge.operation(), "function");
        assert.equal(first.usage.used, 1);
        assert.equal(first.requested, 4n);
    }
});
