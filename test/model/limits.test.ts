import assert from "node:assert/strict";
import { test } from "node:test";
import { ChargeSite, Counter, type Dimension } from "../../dist/model/limits.js";
import { ModuleKey } from "../../dist/model/project.js";
import { Span } from "../../dist/model/span.js";

const moduleKey = new ModuleKey("pkg", "mod");
const zeroSpan = new Span(moduleKey, 0, 0);
const declarationSpan = new Span(moduleKey, 0, 8);
const inventorySite = new ChargeSite(null, null, "inventory");
const decodeSite = new ChargeSite(moduleKey, null, "decode");
const moduleSite = new ChargeSite(moduleKey, zeroSpan, "module");
const functionSite = new ChargeSite(moduleKey, declarationSpan, "function");
const sourceSite = new ChargeSite(moduleKey, declarationSpan, "SYN03");

test("all four dimensions reach their exact ceiling", () => {
    const dimensionCases: readonly {
        readonly dimension: Dimension;
        readonly ceiling: number;
        readonly site: ChargeSite;
    }[] = [
        { dimension: "modules", ceiling: 2, site: inventorySite },
        { dimension: "bytes", ceiling: 5, site: decodeSite },
        { dimension: "nodes", ceiling: 8, site: moduleSite },
        { dimension: "diagnostics", ceiling: 3, site: sourceSite },
    ];
    for (const dimensionCase of dimensionCases) {
        const counter = new Counter(dimensionCase.dimension, dimensionCase.ceiling);
        assert.equal(counter.used(), 0);
        assert.equal(counter.remaining(), dimensionCase.ceiling);
        assert.equal(counter.admit(dimensionCase.ceiling, dimensionCase.site), true);
        assert.equal(counter.used(), dimensionCase.ceiling);
        assert.equal(counter.remaining(), 0);
        assert.equal(counter.stopped(), false);
        assert.equal(counter.admit(1, dimensionCase.site), false);
        assert.equal(counter.used(), dimensionCase.ceiling);
        const issue = counter.issue();
        assert.equal(issue.kind(), "budget");
        assert.equal(issue.dimension(), dimensionCase.dimension);
        assert.equal(issue.used(), dimensionCase.ceiling);
        assert.equal(issue.requested(), 1);
        assert.equal(issue.ceiling(), dimensionCase.ceiling);
        assert.equal(issue.site(), dimensionCase.site);
        assert.equal(counter.stopped(), true);
    }
});

test("refusal at the remaining boundary is sticky for smaller retries", () => {
    const exact = new Counter("nodes", 10);
    assert.equal(exact.admit(7, moduleSite), true);
    assert.equal(exact.admit(3, moduleSite), true);
    assert.equal(exact.used(), 10);
    assert.equal(exact.remaining(), 0);
    assert.equal(exact.stopped(), false);

    const sticky = new Counter("nodes", 10);
    assert.equal(sticky.admit(7, moduleSite), true);
    assert.equal(sticky.admit(4, moduleSite), false);
    const firstIssue = sticky.issue();
    assert.equal(firstIssue.kind(), "budget");
    assert.equal(firstIssue.used(), 7);
    assert.equal(firstIssue.requested(), 4);
    assert.equal(firstIssue.ceiling(), 10);
    assert.equal(sticky.admit(3, moduleSite), false);
    assert.equal(sticky.admit(0, moduleSite), false);
    assert.equal(sticky.issue(), firstIssue);
    assert.equal(sticky.used(), 7);
    assert.equal(sticky.remaining(), 3);
    assert.equal(sticky.stopped(), true);
});

test("uint32 maximum refuses overflow without wrapping", () => {
    const counter = new Counter("bytes", 0xffff_ffff);
    assert.equal(counter.admit(0xffff_fffe, decodeSite), true);
    assert.equal(counter.remaining(), 1);
    assert.equal(counter.admit(2, decodeSite), false);
    assert.equal(counter.used(), 0xffff_fffe);
    assert.equal(counter.remaining(), 1);
    const issue = counter.issue();
    assert.equal(issue.kind(), "budget");
    assert.equal(issue.used(), 0xffff_fffe);
    assert.equal(issue.requested(), 2);
    assert.equal(issue.ceiling(), 0xffff_ffff);
    assert.equal(issue.site(), decodeSite);
});

test("zero cost fits at an exact ceiling", () => {
    const counter = new Counter("diagnostics", 3);
    assert.equal(counter.admit(3, sourceSite), true);
    assert.equal(counter.admit(0, sourceSite), true);
    assert.equal(counter.used(), 3);
    assert.equal(counter.remaining(), 0);
    assert.equal(counter.stopped(), false);
    assert.equal(counter.admit(1, sourceSite), false);
    assert.equal(counter.issue().kind(), "budget");
});

test("physical capacity failure stops before budget is exhausted", () => {
    const counter = new Counter("nodes", 100);
    assert.equal(counter.admit(10, functionSite), true);
    assert.equal(counter.capacity(25, functionSite), false);
    assert.equal(counter.used(), 10);
    assert.equal(counter.remaining(), 90);
    assert.equal(counter.stopped(), true);
    const issue = counter.issue();
    assert.equal(issue.kind(), "capacity");
    assert.equal(issue.dimension(), "nodes");
    assert.equal(issue.used(), 10);
    assert.equal(issue.requested(), 25);
    assert.equal(issue.ceiling(), 100);
    assert.equal(issue.site(), functionSite);
    assert.equal(functionSite.key(), moduleKey);
    assert.equal(functionSite.span(), declarationSpan);
    assert.equal(functionSite.operation(), "function");
});

test("capacity refusal remains sticky across later requests", () => {
    const counter = new Counter("bytes", 40);
    assert.equal(counter.admit(5, decodeSite), true);
    assert.equal(counter.capacity(20, decodeSite), false);
    const firstIssue = counter.issue();
    assert.equal(counter.admit(1, decodeSite), false);
    assert.equal(counter.capacity(1, decodeSite), false);
    assert.equal(counter.issue(), firstIssue);
    assert.equal(counter.used(), 5);
    assert.equal(counter.remaining(), 35);
});

test("invalid unsigned values are rejected before work", () => {
    const counter = new Counter("nodes", 50);
    const invalidValues: readonly number[] = [
        -1,
        1.5,
        0x1_0000_0000,
        Number.NaN,
        Number.POSITIVE_INFINITY,
    ];
    for (const invalid of invalidValues) {
        assert.throws(() => new Counter("nodes", invalid), RangeError);
        assert.throws(() => counter.admit(invalid, moduleSite), RangeError);
        assert.throws(() => counter.capacity(invalid, moduleSite), RangeError);
    }
    assert.throws(() => counter.issue(), RangeError);
    assert.equal(counter.used(), 0);
    assert.equal(counter.remaining(), 50);
    assert.equal(counter.stopped(), false);
    assert.equal(counter.admit(2, moduleSite), true);
    assert.equal(counter.used(), 2);
});

test("stopped counters ignore invalid unsigned retries", () => {
    const counter = new Counter("bytes", 5);
    assert.equal(counter.admit(5, decodeSite), true);
    assert.equal(counter.admit(1, decodeSite), false);
    const firstIssue = counter.issue();
    assert.equal(counter.admit(-1, decodeSite), false);
    assert.equal(counter.admit(1.5, decodeSite), false);
    assert.equal(counter.capacity(0x1_0000_0000, decodeSite), false);
    assert.equal(counter.issue(), firstIssue);
    assert.equal(counter.used(), 5);
    assert.equal(counter.remaining(), 0);
});

test("a whole function is admitted atomically before the next token", () => {
    const source = new ChargeSite(moduleKey, new Span(moduleKey, 0, 31), "function");
    for (let ceiling = 1; ceiling <= 5; ceiling++) {
        const counter = new Counter("nodes", ceiling);
        assert.equal(counter.admit(1, moduleSite), true);
        assert.equal(counter.admit(4, source), ceiling === 5);
        if (ceiling === 5) {
            assert.equal(counter.used(), 5);
            continue;
        }
        const first = counter.issue();
        assert.equal(first.site(), source);
        assert.equal(first.used(), 1);
        assert.equal(first.requested(), 4);
        assert.equal(counter.admit(0, moduleSite), false);
        assert.equal(counter.issue(), first);
    }
});
