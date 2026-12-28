import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/host";

function check(text, expected = []) {
    const project = api.createProject(false);
    api.limitSource(project, 2, 100000, 10000, 100);
    api.limitAnalysis(project, 128, 1000000, 100);
    api.limitEvaluation(project, 1000, 64, 10000);
    if (text.includes('from "./address"')) {
        const address = `import { ImplicitlyCopyable, Plain, ThreadBound } from "lang:capabilities";
            export declare class Address<T extends Plain> implements ImplicitlyCopyable, ThreadBound {}`;
        api.addModule(project, "app", "address.ts", Buffer.from(address));
        api.nameItems(project, "app", "address.ts", address);
        api.nameItem(project, "Address", "address");
        api.stateFact(project, "address", "whole", 0, "category", "handle");
        api.stateFact(project, "address", "whole", 0, "identity", "yes");
        api.stateFact(project, "address", "whole", 0, "runtime", "pointer.Pointer");
        api.stateFact(project, "address", "type", 0, "storage", "absent");
        api.stateFact(project, "address", "type", 0, "takes", "any");
    }
    api.addModule(project, "app", "entry.ts", Buffer.from('import { Atomic } from "lang:threads";\n' + text));
    api.addRoot(project, "app", "entry.ts");
    const result = api.checkSource(project);
    assert.deepEqual(result.diagnostics.map(d => d.code), expected, text + JSON.stringify(result.diagnostics));
    assert.equal(result.program !== null, expected.length === 0, text);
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
    check("export function bad(a: Atomic<float32>): void {}", ["RESOURCE01"]);
});

test("ordinary uint8 constants, aliases and static arguments", () => {
    check(`const readOrder: uint8 = 1;
        export function read(a: Atomic<int32>): int32 { const alias = readOrder; return a.load(alias); }`);
    for (const [value, diagnostics] of [[1, []], [2, ["ORDER01"]]]) {
        check(`import { comptime } from "lang:comptime"; function read<N extends comptime<uint8>>(a: Atomic<int32>): int32 { return a.load(N); }
            export function run(a: Atomic<int32>): int32 { return read<${value}>(a); }`, diagnostics);
    }
    for (const invalid of ["a.load(n)", "a.load(5)", "a.load(2)", "a.load(3)", "a.store(1, 1)", "a.store(1, 3)"]) {
        check(`export function bad(a: Atomic<int32>, n: uint8): void { ${invalid}; }`, ["ORDER01"]);
    }
});

test("compare-exchange accepts exactly the part 9 order pairs", () => {
    const permitted = [[0], [0,1], [0], [0,1], [0,1,4]];
    for (let success = 0; success < 5; ++success) {
        for (let failure = 0; failure < 5; ++failure) {
            check(`export function update(a: Atomic<int32>): int32 {
                return a.compareExchange(1, 2, ${success}, ${failure});
            }`, permitted[success].includes(failure) ? [] : ["ORDER01"]);
        }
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
