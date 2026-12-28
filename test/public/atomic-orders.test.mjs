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

const words = `import { Word, init, load as readWord, store, exchange, compareExchange, fetchAdd } from "lang:atomic";
import { comptime } from "lang:comptime";
`;

test("word source operations evaluate through the six machine actions with one stable identity", () => {
    check(words + `function update<S extends comptime<uint8>, F extends comptime<uint8>>(w: Word<uint8>): uint8 {
        return compareExchange<uint8, S, F>(w, 8, 255);
    }
    function exercise(): uint8 {
        const w = init<uint8>(3);
        if (readWord<uint8, 1>(w) !== 3) throw new Error("init");
        store<uint8, 2>(w, 4);
        if (exchange<uint8, 3>(w, 8) !== 4) throw new Error("exchange");
        if (compareExchange<uint8, 0, 4>(w, 7, 9) !== 8) throw new Error("failed comparison");
        if (update<2, 1>(w) !== 8) throw new Error("success");
        if (fetchAdd<uint8, 0>(w, 2) !== 255) throw new Error("old value");
        if (readWord<uint8, 4>(w) !== 1) throw new Error("wrap");
        return readWord<uint8, 0>(w);
    }
    export function run(): uint8 { return comptime(exercise()); }`);
});

test("word element admission covers every integer width, boolean and registered native addresses", () => {
    for (const type of ["int8","uint8","int16","uint16","int32","uint32","int64","uint64"]) {
        check(words + `export function change(w: Word<${type}>, v: ${type}): ${type} { return fetchAdd<${type}, 0>(w, v); }`);
    }
    check(words + `export function flag(w: Word<boolean>): boolean { return exchange<boolean, 4>(w, true); }`);
    const pointer = words + `import { Address } from "./address"; type Ptr = Address<uint8>;`;
    check(pointer + `export function set(w: Word<Ptr>, p: Ptr): Ptr { return exchange<Ptr, 0>(w, p); }`);
    check(pointer + `export function add(w: Word<Ptr>, p: Ptr): Ptr { return fetchAdd<Ptr, 0>(w, p); }`, ["RESOURCE01"]);
    for (const type of ["string","float32","float64","int128","uint128","uint8 | null"]) {
        check(words + `export function bad(w: Word<${type}>): void {}`, ["RESOURCE01"]);
    }
    check(words + `export function bad(): void { init<string>("x"); }`, ["RESOURCE01"]);
    check(words + `import { copy } from "lang:ownership";
        export function bad(w: Word<int32>): Word<int32> { return copy(w); }`, ["CAP04"]);
});

test("generic declarations cannot hide invalid word fields or a noninteger addition", () => {
    const generic = words + `import { Copy } from "lang:capabilities"; import { origins } from "lang:ownership";`;
    check(generic + `class Box<T extends Copy> {
        readonly w: Word<T>;
        constructor(v: T) { this.w = init<T>(v); }
    }
    export function take(box: Box<float64>): void {}`, ["RESOURCE01"]);
    for (const [type, expected] of [["uint32", []], ["boolean", ["RESOURCE01"]]]) {
        for (const code of ["0", "O"]) {
            check(generic + `function add<T extends Copy, O extends comptime<uint8>>(w: Word<T>, n: T): origins<T, w> {
                return fetchAdd<T, ${code}>(w, n);
            }
            export function change(w: Word<${type}>, n: ${type}): ${type} { return add<${type}, 0>(w, n); }`, expected);
        }
    }
});

test("word validation checks type and operand arities separately and requires static orders", () => {
    check(words + `export function literal(): Word<uint8> { return init(1); }
        export function infer(n: int32): int32 { const w = init(n); return readWord<int32, 0>(w); }`);
    for (const call of ["readWord(w)", "readWord<uint32>(w)", "store<uint32, 2, 1>(w, 1)", "compareExchange<uint32, 0>(w, 1, 2)"]) {
        check(words + `export function bad(w: Word<uint32>): void { ${call}; }`, ["SIG03"]);
    }
    check(words + `export function bad(w: Word<uint32>): void { store<uint32, 2>(w); }`, ["CALL02"]);
    check(words + `export function bad(w: Word<uint32>, n: uint8): void { readWord<uint32, n>(w); }`, ["CONST03"]);
    check(words + `export function bad(w: Word<uint32>): void { readWord<uint32, 2>(w); }`, ["CALL03"]);
    check(words + `export function bad(w: Word<uint32>): void { store<uint32, 1>(w, 0); }`, ["CALL03"]);
});

test("word orders have independent domains and point at the offending written type argument", () => {
    for (const success of [0, 1, 2, 3, 4, 5, 255]) {
        for (const failure of [0, 1, 2, 3, 4, 5, 255]) {
            const first = success > 4;
            const expected = first || ![0, 1, 4].includes(failure) ? ["CALL03"] : [];
            const [direct] = check(words + `export function pair(w: Word<uint32>): uint32 {
                return compareExchange<uint32, ${success}, ${failure}>(w, 1, 2);
            }`, expected);
            const [generic] = check(words + `function pair<S extends comptime<uint8>, F extends comptime<uint8>>(w: Word<uint32>): uint32 {
                return compareExchange<uint32, S, F>(w, 1, 2);
            }
            export function run(w: Word<uint32>): uint32 { return pair<${success}, ${failure}>(w); }`, expected);
            if (expected.length) {
                assert.equal(direct.argument, String(first ? success : failure));
                assert.equal(generic.argument, first ? "S" : "F");
            }
        }
    }
    for (const pair of ["S, 2", "5, S"]) {
        check(words + `function unused<S extends comptime<uint8>>(w: Word<uint32>): uint32 {
            return compareExchange<uint32, ${pair}>(w, 1, 2);
        }
        export function main(): void {}`, ["CALL03"]);
    }
});
