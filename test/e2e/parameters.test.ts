import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { evaluation, check, good } from "../fixtures/consumer.ts";

const helper = "function mark(main: (string), seen: boolean,) : void {}";
const sample = helper + good;

test("each parameter, definition and grouped annotation names its real callable slot", () => {
    const outcome = check(sample, new ProjectLimits(1, sample.length, 16, 0, 1, 0xffff_ffff, 0xffff_ffff, evaluation));
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const unit = program.source(program.root().module()).value();
    const marker = program.entry(program.entries().at(0)).value();
    const main = program.entry(program.root().entry()).value();
    assert.equal(main.name(), "main");
    assert.equal(marker.name(), "mark");
    assert.equal(unit.nodes().count(), 16);
    const callable = program.type(marker.callableType()).value();
    const children = unit.node(marker.functionNode()).value().children();
    assert.equal(children.count(), 5);
    assert.equal(children.at(4).same(marker.body()), true);
    assert.equal(callable.parameterCount(), 2);
    assert.equal(program.type(callable.parameterType(0)).value().kind(), "String");
    assert.equal(program.type(callable.parameterType(1)).value().kind(), "Boolean");
    for (const bad of [-1, 0.5, 2, 0x100000000]) assert.throws(() => callable.parameterType(bad), RangeError);
    assert.throws(() => program.type(callable.resultType()).value().parameterCount(), /Expected callable/);
    const roles: [number, string, number | null][] = [
        [3, "Parameter", 0], [4, "ParameterName", 0], [5, "Annotation", 0], [6, "Annotation", 0],
        [7, "Parameter", 1], [8, "ParameterName", 1], [9, "Annotation", 1], [10, "Annotation", null],
    ];
    for (const [index, role, slot] of roles) {
        const node = unit.nodes().at(index);
        const use = program.use(node, marker.context()).value();
        assert.equal(use.kind(), role);
        assert.equal(use.parameterPosition(), slot);
        assert.equal(use.type().same(slot === null ? marker.resultType() : callable.parameterType(slot)), true);
        assert.equal(program.use(node, main.context()).issue().code(), "REF04");
    }
    assert.equal(unit.node(unit.nodes().at(4)).value().name(), "main");
    assert.equal(unit.node(unit.nodes().at(8)).value().name(), "seen");
    assert.equal(check(helper).diagnostics().at(0).code(), "ENTRY01");
});

test("overload identity uses ordered input types, not grouping, local names, absence spelling or result", () => {
    const source = "function f(x: string, y: boolean): void {}"
        + "function f(y: boolean, x: string): void {}"
        + "function g(first: string, last: (boolean)): void {}"
        + "function h(z: null): void {}function k(z: undefined): void {}" + good;
    const outcome = check(source);
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const entry = (ordinal: number) => program.entry(program.entries().at(ordinal)).value();
    assert.equal(entry(0).callableType().same(entry(1).callableType()), false);
    assert.equal(entry(0).callableType().same(entry(2).callableType()), true);
    assert.equal(entry(3).callableType().same(entry(4).callableType()), true);
    const type = program.type(entry(3).callableType()).value().parameterType(0);
    assert.equal(program.type(type).value().kind(), "Absence");
    const crossed = check("function f(x: null): void {}function f(y: (undefined)): boolean {}" + good);
    assert.equal(crossed.kind(), Rejected);
    assert.equal(crossed.diagnostics().count(), 2);
    assert.equal(crossed.diagnostics().at(0).code(), "BIND01");
    assert.equal(crossed.diagnostics().at(0).related().at(0).span().start(), 9);
    assert.equal(crossed.diagnostics().at(1).code(), "BODY01");
});

test("illicit parameter and root forms cannot acquire an entry", () => {
    const cases: [string, string, string][] = [
        ["function f(name: (void)): void {}" + good, "SIG01", "(void)"],
        [good + "function main(flag: boolean): void {}", "ENTRY04", "main"],
        ["export function main(text: string): void {}", "ENTRY03", "text: string"],
        ["function f(flag): void {}" + good, "SYN03", ")"],
        ["function f(flag?: string): void {}" + good, "SYN03", "?"],
        ["function f(flag: string = ''): void {}" + good, "SYN03", "="],
        ["function f(...items: string): void {}" + good, "SYN03", "."],
        ["function f(flag: string,,): void {}" + good, "SYN03", ","],
        ["function f(): never {}" + good, "BODY01", "}"],
    ];
    for (const [input, code, text] of cases) {
        const outcome = check(input);
        assert.equal(outcome.kind(), Rejected, input);
        const findings = outcome.diagnostics();
        assert.equal(findings.count(), 1, input);
        const issue = findings.at(0);
        assert.equal(issue.code(), code, input);
        assert.equal(input.slice(issue.span().start(), issue.span().end()), text, input);
    }
});

test("each real parameter reserves its three nodes before the annotation or any later token", () => {
    const damaged = "function f(label: /*";
    for (const limit of [1, 2, 3]) {
        const outcome = check(damaged, new ProjectLimits(1, damaged.length, limit, 0, 0, 0xffff_ffff, 0xffff_ffff, evaluation));
        assert.equal(outcome.kind(), Limited);
        const issue = outcome.limit();
        assert.equal(issue.site().operation(), "parameter");
        assert.equal(issue.site().span()?.start(), 11);
        assert.deepEqual([issue.dimension(), issue.used(), issue.requested()], ["nodes", 1, 3]);
    }
    assert.equal(check(damaged, new ProjectLimits(1, damaged.length, 4, 1, 0, 0xffff_ffff, 0xffff_ffff, evaluation)).diagnostics().at(0).code(), "SYN01");
    for (let limit = 0; limit < 16; limit++) {
        assert.equal(check(sample, new ProjectLimits(1, sample.length, limit, 0, 1, 0xffff_ffff, 0xffff_ffff, evaluation)).kind(), Limited);
    }
});
