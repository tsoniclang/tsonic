import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/entry/wide-packed.tsonic.ts", { roots: ["src/index.ts"] });
});

function check(text, code = null) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 100000, 10000, 100);
    api.limitAnalysis(project, 128, 1000000, 1000);
    api.limitEvaluation(project, 10000, 64, 500000);
    api.addModule(project, "app", "entry.ts", Buffer.from(text));
    api.addRoot(project, "app", "entry.ts");
    const result = api.checkSource(project);
    const actual = [...result.diagnostics].map(row => row.code);
    if (code !== null) {
        assert.ok(actual.includes(code), JSON.stringify(actual));
        assert.equal(result.assembly, null);
        return;
    }
    assert.deepEqual(actual, []);
    assert.ok(result.assembly?.program, result.limit?.dimension ?? result.issue);
    return result.assembly?.program;
}

test("integer limits, sign, unsigned reduction, division by zero and direct floating rounding", () => {
    for (const signed of [true, false]) {
        const limit = 1n << (signed ? 127n : 128n);
        const min = signed ? -limit : 0n;
        for (const n of [min - 1n, min, -1n, 0n, 1n, 1n << 64n, 1n << 96n, limit - 1n, limit]) {
            assert.equal(api.spelling128(String(n), signed), n < min || n >= limit ? null : String(n));
        }
    }
    assert.equal(api.boundary128(), true);
});

test("wide declarations, open numeric bounds, independent constants and 128-bit shifts", () => {
    check(`const max: uint128 = 0xffff_ffff_ffff_ffff_ffff_ffff_ffff_ffff;
        const min: int128 = -170141183460469231731687303715884105728;
        function bump<T extends int64 | int128>(n: T): T { return n + 1; }
        export function take(x: int128): int128 { return bump<int128>(x) + min; }
        export function bits(): uint128 { return max >>> 127; }`);
});

const markers = 'import { attr, packed, align } from "lang:attributes"; import { Plain } from "lang:capabilities"; ';
const header = `class Header implements Plain {
    tag: uint8; length: uint32;
    constructor(tag: uint8, length: uint32) { this.tag = tag; this.length = length; }
}`;
const reversed = header.replace("tag: uint8; length: uint32;", "length: uint32; tag: uint8;");

for (const [cap, stride, offset] of [
    [1, 5, 1],
    [2, 6, 2],
    [4, 8, 4],
]) {
    test("written order and natural extent under packed " + cap, () => {
        const program = check(
            markers +
                `attr(packed(${cap})); ${header}
            type Alias = Header;
            export function get(h: Alias): uint32 { return h.length; }`,
        );
        assert.deepEqual(api.packedFacts(program, 0), [stride, stride, cap, 0, 0, 1, offset]);
    });
}

test("two nominal classes retain written field order and outer alignment", () => {
    const program = check(
        markers +
            `attr(packed(1)); ${header}
        attr(packed(1), align(4)); ${reversed.replace("Header", "Two")}
        export function get(a: Header, b: Two): uint32 { return a.length + b.length; }`,
    );
    assert.deepEqual(api.packedFacts(program, 0), [5, 5, 1, 0, 0, 1, 1]);
    assert.deepEqual(api.packedFacts(program, 1), [8, 8, 4, 0, 0, 1, 4]);
});

test("closed applications use the actual field width including uint128", () => {
    const program = check(
        markers +
            `attr(packed(2));
        class Packet<T extends Plain> implements Plain {
            tag: uint8; value: T;
            constructor(x: owned<T>) { this.tag = 0; this.value = move(x); }
        }
        export function get(a: Packet<uint32>, b: Packet<uint128>): uint32 { return a.value; }`,
    );
    assert.deepEqual(api.packedFacts(program, 0), [6, 6, 2, 0, 0, 1, 2]);
    assert.deepEqual(api.packedFacts(program, 1), [18, 18, 2, 0, 0, 1, 2]);
});

test("an aligned loan works and the unaligned field permits only value access", () => {
    const entry = "export function get(h: Header): borrow<uint32, h> { return h.length; }";
    check(markers + "attr(packed(1), align(4)); " + reversed + entry);
    check(markers + "attr(packed(1)); " + header + entry, "ATTR02");
    check(markers + "attr(packed(1)); " + header + "export function set(h: mut<Header>): void { h.length = 5; }");
});

test("a nested loan depends on the total displacement", () => {
    const source =
        markers +
        `attr(packed(1)); ${header}
        attr(packed(1), align(4));
        class Outer implements Plain {
            a: uint8; b: uint16; h: Header;
            constructor(h: owned<Header>) { this.a = 0; this.b = 0; this.h = move(h); }
        }
        export function get(o: Outer): borrow<uint32, o> { return o.h.length; }`;
    check(source);
    check(source.replace("b: uint16", "b: uint8"), "ATTR02");
});

test("records, invalid caps and non-Plain declarations fail even when unused", () => {
    const entry = "export function f(): void {}";
    check(markers + "attr(packed(1)); type Header = { n: uint32 }; " + entry, "ATTR02");
    check(markers + "attr(packed(3)); " + header + entry, "ATTR03");
    check(markers + "attr(packed(1)); " + header.replace(" implements Plain", "") + entry, "ATTR02");
});

test("nested offsets, varying indices and a 64-bit address limit", () => {
    assert.equal(api.nestedProjection(), true);
});
