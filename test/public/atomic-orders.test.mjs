import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/host";

function check(text, expected = []) {
    const project = api.createProject(false);
    api.limitSource(project, 2, 100000, 10000, 100);
    api.limitAnalysis(project, 128, 1000000, 100);
    api.limitEvaluation(project, 1000, 64, 10000);
    if (text.includes('from "./address"')) {
        const address = `import { Copy, Plain, ThreadBound } from "lang:capabilities";
            export declare class Address<T extends Plain> implements Copy, ThreadBound {}`;
        api.addModule(project, "app", "address.ts", Buffer.from(address));
        api.nameItems(project, "app", "address.ts", address);
        api.nameItem(project, "Address", "address");
        api.stateFact(project, "address", "whole", 0, "category", "handle");
        api.stateFact(project, "address", "whole", 0, "identity", "yes");
        api.stateFact(project, "address", "whole", 0, "runtime", "pointer.Pointer");
        api.stateFact(project, "address", "type", 0, "storage", "absent");
        api.stateFact(project, "address", "type", 0, "takes", "any");
    }
    const source = 'import { Atomic } from "lang:threads";\n' + text;
    api.addModule(project, "app", "entry.ts", Buffer.from(source));
    api.addRoot(project, "app", "entry.ts");
    const result = api.checkSource(project);
    assert.deepEqual(result.diagnostics.map(d => d.code), expected, text + JSON.stringify(result.diagnostics));
    assert.equal(result.program !== null, expected.length === 0, text);
    return result.diagnostics.map(d => ({
        ...d, argument: source.slice(d.site.start, d.site.end),
    }));
}

test("atomic update domains, defaults and unchanged result types", () => {
    for (const type of ["int8","uint8","int16","uint16","int32","uint32","int64","uint64"]) {
        check(`export function update(a: Atomic<${type}>, n: ${type}): ${type} {
            const before = a.exchange(a.load());
            a.store(before, 2);
            a.compareExchange(before, n, 3);
            return a.fetchAdd(n, 0);
        }`);
    }
    check("export function flag(a: Atomic<boolean>): boolean { return a.exchange(true, 4); }");
    check("export function bad(a: Atomic<boolean>): boolean { return a.fetchAdd(false); }", ["FIELD04"]);
    for (const type of ["float32", "float64", "int128", "uint128"]) {
        check(`export function bad(a: Atomic<${type}>): void {}`, ["RESOURCE01"]);
    }
});

test("ordinary uint8 constants, aliases and static arguments", () => {
    check(`const readOrder: uint8 = 1;
        export function read(a: Atomic<int32>): int32 { const alias = readOrder; return a.load(alias); }`);
    for (const [value, diagnostics] of [[1, []], [2, ["CALL03"]]]) {
        check(`import { comptime } from "lang:comptime"; function read<N extends comptime<uint8>>(a: Atomic<int32>): int32 { return a.load(N); }
            export function run(a: Atomic<int32>): int32 { return read<${value}>(a); }`, diagnostics);
    }
    const [runtime] = check("export function bad(a: Atomic<int32>, n: uint8): void { a.load(n); }", ["CONST03"]);
    assert.equal(runtime.argument, "n");
    for (const invalid of ["a.load(5)", "a.load(2)", "a.load(3)", "a.store(1, 1)", "a.store(1, 3)"]) {
        check(`export function bad(a: Atomic<int32>, n: uint8): void { ${invalid}; }`, ["CALL03"]);
    }
});

test("compare-exchange admits all fifteen independent success and failure orders", () => {
    const codes = [0, 1, 2, 3, 4, 5, 255];
    for (const success of codes) {
        for (const failure of codes) {
            const first = success > 4;
            const expected = first || ![0, 1, 4].includes(failure) ? ["CALL03"] : [];
            const [closed] = check(`import { comptime } from "lang:comptime";
                function pair<S extends comptime<uint8>, F extends comptime<uint8>>(a: Atomic<int32>): int32 {
                    return a.compareExchange(1, 2, S, F);
                }
                export function update(a: Atomic<int32>): int32 { return pair<${success}, ${failure}>(a); }`, expected);
            const [direct] = check(`export function update(a: Atomic<int32>): int32 {
                return a.compareExchange(1, 2, ${success}, ${failure});
            }`, expected);
            if (!expected.length) continue;
            const allowed = first ? "memory order 0, 1, 2, 3, 4" : "failure order 0, 1, 4";
            for (const finding of [closed, direct]) {
                assert.equal(finding.actual, first ? success : failure);
                assert.equal(finding.expected, allowed);
            }
            assert.equal(closed.argument, first ? "S" : "F");
            assert.ok(closed.related.length > 0);
            assert.equal(direct.argument, String(first ? success : failure));
        }
    }
});

test("a known invalid order is rejected while the other stays open", () => {
    for (const [pair, expected] of [["5, F", "5"], ["S, 2", "2"]]) {
        const [finding] = check(`import { comptime } from "lang:comptime";
            function unused<S extends comptime<uint8>, F extends comptime<uint8>>(a: Atomic<int32>): int32 {
                return a.compareExchange(1, 2, ${pair});
            }
            export function main(): void {}`, ["CALL03"]);
        assert.equal(finding.argument, expected);
    }
});

test("the registered pointer role may be exchanged but never incremented", () => {
    const declaration = `import { Address } from "./address"; type Ptr = Address<uint8>;`;
    check(declaration + `export function replaceAddress(a: Atomic<Ptr>, p: Ptr): Ptr {
        const other = new Atomic<Ptr>(p);
        other.store(a.exchange(p, 2));
        return a.compareExchange(other.load(1), p, 3, 1);
    }`);
    check(declaration + "export function bad(a: Atomic<Ptr>, p: Ptr): Ptr { return a.fetchAdd(p); }", ["FIELD04"]);
    check("class Pointer {} export function bad(a: Atomic<Pointer>): void {}", ["RESOURCE01"]);
});

test("every single order and both uint8 boundaries", () => {
    for (const order of [0, 1, 2, 3, 4, 5, 255]) {
        for (const [op, valid] of [["load(", [0,1,4]], ["store(1,", [0,2,4]],
            ["exchange(1,", [0,1,2,3,4]], ["fetchAdd(1,", [0,1,2,3,4]]]) {
            const [finding] = check(`export function run(a: Atomic<int32>): void { a.${op}${order}); }`,
                valid.includes(order) ? [] : ["CALL03"]);
            if (finding) {
                assert.equal(finding.argument, String(order));
                assert.equal(finding.expected, "memory order " + valid.join(", "));
                assert.equal(finding.actual, order);
            }
        }
    }
});
