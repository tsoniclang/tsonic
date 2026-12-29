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
            import { attr, native } from "lang:attributes";
            attr(native({ category: "handle", identity: true, runtime: "pointer.Pointer", types: [{ storage: "absent", takes: "any" }] }));
            export declare class Address<T extends Plain> implements Copy, ThreadBound {}`;
        api.addModule(project, "app", "address.ts", Buffer.from(address));
    }
    const source = text;
    api.addModule(project, "app", "entry.ts", Buffer.from(source));
    api.addRoot(project, "app", "entry.ts");
    const result = api.checkSource(project);
    assert.deepEqual(
        result.diagnostics.map(d => d.code),
        expected,
        text + JSON.stringify(result.diagnostics),
    );
    assert.equal(result.assembly !== null, expected.length === 0, text);
    return result.diagnostics.map(d => ({
        ...d,
        argument: source.slice(d.site.start, d.site.end),
    }));
}

const words = `import { Word, init, load as readWord, store, exchange, compareExchange, fetchAdd } from "lang:atomic";
import { comptime } from "lang:comptime";
`;

test("static order inputs include named constants and generic arguments", () => {
    check(
        words +
            `const readOrder: uint8 = 1;
        export function read(a: Word<int32>): int32 { const alias = readOrder; return readWord<int32, alias>(a); }`,
    );
    for (const [value, expected] of [
        [1, []],
        [2, ["CALL03"]],
    ]) {
        check(
            words +
                `function read<N extends comptime<uint8>>(a: Word<int32>): int32 { return readWord<int32, N>(a); }
            export function run(a: Word<int32>): int32 { return read<${value}>(a); }`,
            expected,
        );
    }
});

test("every single order and both uint8 boundaries", () => {
    for (const order of [0, 1, 2, 3, 4, 5, 255]) {
        for (const [op, valid] of [
            ["readWord", [0, 1, 4]],
            ["store", [0, 2, 4]],
            ["exchange", [0, 1, 2, 3, 4]],
            ["fetchAdd", [0, 1, 2, 3, 4]],
        ]) {
            const args = op === "readWord" ? "a" : "a, 1";
            const [finding] = check(
                words + `export function run(a: Word<int32>): void { ${op}<int32, ${order}>(${args}); }`,
                valid.includes(order) ? [] : ["CALL03"],
            );
            if (finding) {
                assert.equal(finding.argument, String(order));
                assert.equal(finding.expected, "memory order " + valid.join(", "));
                assert.equal(finding.actual, order);
            }
        }
    }
});

test("word source operations evaluate through the six machine actions with one stable identity", () => {
    check(
        words +
            `function update<S extends comptime<uint8>, F extends comptime<uint8>>(w: Word<uint8>): uint8 {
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
    export function run(): uint8 { return comptime(exercise()); }`,
    );
});

test("word element admission covers every integer width, boolean and registered native addresses", () => {
    for (const type of ["int8", "uint8", "int16", "uint16", "int32", "uint32", "int64", "uint64"]) {
        check(
            words +
                `export function change(w: Word<${type}>, v: ${type}): ${type} { return fetchAdd<${type}, 0>(w, v); }`,
        );
    }
    check(words + `export function flag(w: Word<boolean>): boolean { return exchange<boolean, 4>(w, true); }`);
    const pointer = words + `import { Address } from "./address"; type Ptr = Address<uint8>;`;
    check(pointer + `export function swap(w: Word<Ptr>, p: Ptr): Ptr { return exchange<Ptr, 0>(w, p); }`);
    check(
        pointer +
            `export function set(w: Word<Ptr>, p: Ptr): Ptr {
        const other = init<Ptr>(p);
        store<Ptr, 4>(other, exchange<Ptr, 2>(w, p));
        return compareExchange<Ptr, 3, 1>(w, readWord<Ptr, 1>(other), p);
    }`,
    );
    check(words + "class Pointer {} export function bad(a: Word<Pointer>): void {}", ["RESOURCE01"]);
    check(pointer + `export function add(w: Word<Ptr>, p: Ptr): Ptr { return fetchAdd<Ptr, 0>(w, p); }`, [
        "RESOURCE01",
    ]);
    for (const type of ["string", "float32", "float64", "int128", "uint128", "uint8 | null"]) {
        check(words + `export function bad(w: Word<${type}>): void {}`, ["RESOURCE01"]);
    }
    check(words + `export function bad(): void { init<string>("x"); }`, ["RESOURCE01"]);
    check(
        words +
            `import { clone } from "lang:ownership";
        export function bad(w: Word<int32>): Word<int32> { return w.clone(); }`,
        ["CAP04"],
    );
});

test("generic declarations cannot hide invalid word fields or a noninteger addition", () => {
    const generic = words + `import { Copy } from "lang:capabilities"; import { origins } from "lang:ownership";`;
    check(
        generic +
            `class Box<T extends Copy> {
        readonly w: Word<T>;
        constructor(v: T) { this.w = init<T>(v); }
    }
    export function take(box: Box<float64>): void {}`,
        ["RESOURCE01"],
    );
    for (const [type, expected] of [
        ["uint32", []],
        ["boolean", ["RESOURCE01"]],
    ]) {
        for (const code of ["0", "O"]) {
            check(
                generic +
                    `function add<T extends Copy, O extends comptime<uint8>>(w: Word<T>, n: T): origins<T, w> {
                return fetchAdd<T, ${code}>(w, n);
            }
            export function change(w: Word<${type}>, n: ${type}): ${type} { return add<${type}, 0>(w, n); }`,
                expected,
            );
        }
    }
});

test("word validation checks type and operand arities separately and requires static orders", () => {
    check(
        words +
            `export function literal(): Word<uint8> { return init(1); }
        export function infer(n: int32): int32 { const w = init(n); return readWord<int32, 0>(w); }`,
    );
    for (const call of [
        "readWord(w)",
        "readWord<uint32>(w)",
        "store<uint32, 2, 1>(w, 1)",
        "compareExchange<uint32, 0>(w, 1, 2)",
    ]) {
        check(words + `export function bad(w: Word<uint32>): void { ${call}; }`, ["SIG03"]);
    }
    check(words + `export function bad(w: Word<uint32>): void { store<uint32, 2>(w); }`, ["CALL02"]);
    const [bad] = check(words + `export function bad(w: Word<uint32>, n: uint8): void { readWord<uint32, n>(w); }`, [
        "CONST03",
    ]);
    assert.equal(bad.argument, "n");
    check(words + `export function bad(w: Word<uint32>): void { readWord<uint32, 2>(w); }`, ["CALL03"]);
    check(words + `export function bad(w: Word<uint32>): void { store<uint32, 1>(w, 0); }`, ["CALL03"]);
});

test("word orders have independent domains and point at the offending written type argument", () => {
    for (const success of [0, 1, 2, 3, 4, 5, 255]) {
        for (const failure of [0, 1, 2, 3, 4, 5, 255]) {
            const first = success > 4;
            const expected = first || ![0, 1, 4].includes(failure) ? ["CALL03"] : [];
            const [direct] = check(
                words +
                    `export function pair(w: Word<uint32>): uint32 {
                return compareExchange<uint32, ${success}, ${failure}>(w, 1, 2);
            }`,
                expected,
            );
            const [generic] = check(
                words +
                    `function pair<S extends comptime<uint8>, F extends comptime<uint8>>(w: Word<uint32>): uint32 {
                return compareExchange<uint32, S, F>(w, 1, 2);
            }
            export function run(w: Word<uint32>): uint32 { return pair<${success}, ${failure}>(w); }`,
                expected,
            );
            if (expected.length) {
                const allowed = first ? "memory order 0, 1, 2, 3, 4" : "failure order 0, 1, 4";
                for (const finding of [generic, direct]) {
                    assert.equal(finding.actual, first ? success : failure);
                    assert.equal(finding.expected, allowed);
                }
                assert.ok(generic.related.length > 0);
                assert.equal(direct.argument, String(first ? success : failure));
                assert.equal(generic.argument, first ? "S" : "F");
            }
        }
    }
    for (const pair of ["S, 2", "5, S"]) {
        const [bad] = check(
            words +
                `function unused<S extends comptime<uint8>>(w: Word<uint32>): uint32 {
            return compareExchange<uint32, ${pair}>(w, 1, 2);
        }
        export function main(): void {}`,
            ["CALL03"],
        );
        assert.equal(bad.argument, pair.startsWith("5") ? "5" : "2");
    }
});
