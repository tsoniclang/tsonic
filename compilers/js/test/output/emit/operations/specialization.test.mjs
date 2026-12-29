import { examples } from "../../../support/run-text.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { counted } from "../../../support/calls.mjs";
import { compile, exercise } from "../../../support/project.mjs";
import { fixture } from "../../../support/recorder.mjs";

const cases = await examples("generics/numbers/by-width");

test("C01 nested constructors and a unary alias produce ordinary concrete fields", () => {
    const source = cases["nested-constructors-concrete-fields"].source;
    const output = compile({ "main.ts": source }, { names: ["boxed", "named"] });
    exercise(
        output,
        `
        assert.equal(api.boxed.length, 1);
        assert.equal(api.boxed({item:{item:42}}), 42);
        assert.equal(api.named.length, 1);
        assert.equal(api.named({second:{second:11}}), 11);
    `,
    );
});

test("C04 empty storage, bounded indices and checked dynamic accesses have distinct behavior", () => {
    const source = cases["empty-storage-bounded-and-checked-index"].source;
    const names = ["none", "read", "ordinary"];
    exercise(
        compile({ "main.ts": source }, { names }),
        `
        assert.equal(api.none(0), true);
        assert.equal(api.none(4294967295), true);
        assert.equal(api.read(0), 1);
        assert.equal(api.read(3), 4);
        assert.equal(api.read(4), null);
        assert.equal(api.ordinary(3), 4);
        assert.throws(() => api.ordinary(4), {category:"Bounds", operation:"Index"});
    `,
    );
    compile({ "main.ts": source.replace("data[n]", "data[4]") }, { names, reject: /INDEX01/ });
});

test("C05 each sample demand shares code by width and reads again every time", () => {
    const microphone = fixture("fixtures.ts").split("export class Microphone")[1].split("export class Recorder")[0];
    const files = {
        "fixtures.ts": "export class Microphone" + microphone,
        "samples.ts": fixture("samples.ts"),
        "main.ts": `
            import { Microphone } from "./fixtures.js";
            import { readSamples } from "./samples.js";
            class Samples {
                first: float32; second: float32; third: float32;
                constructor(a: float32, b: float32, c: float32) {
                    this.first = a; this.second = b; this.third = c;
                }
            }
            export function blocks(m: mut<Microphone>): Samples {
                const a = readSamples<4>(m);
                const b = readSamples<4>(m);
                const c = readSamples<8>(m);
                return new Samples(a[0], b[0], c[0]);
            }
            export function large(m: mut<Microphone>): float32 {
                const a = readSamples<1024>(m);
                const b = readSamples<1024>(m);
                return b[0] - a[0];
            }
            function ordinary(n: int32): int32 { return n; }
            export function runtime(n: int32): int32 { return ordinary(4) + ordinary(n); }
        `,
    };
    const output = compile(files, { names: ["blocks", "large", "runtime"] });
    const count = counted(output.cwd, env =>
        exercise(
            output,
            `
        const a = {count:0}, b = {count:0};
        assert.deepEqual(api.blocks([a], 0), {first:1, second:5, third:9});
        assert.equal(a.count, 16);
        assert.equal(api.large([b], 0), 1024);
        assert.equal(b.count, 2048);
        assert.equal(api.runtime(7), 11);
        assert.equal(api.runtime(-6), -2);
    `,
            { env },
        ),
    );
    // The widths 4, 8 and 1024 are three functions. A number that is only an argument makes no second one.
    assert.deepEqual(count("readSamples"), [1, 2, 2]);
    assert.deepEqual(count("ordinary"), [4]);
});

test("C06–08 required loops and recursion agree with live code at two downstream widths", () => {
    const files = {
        "library.ts": `
            export function recurse(n: int32): int32 {
                if (n === 0) return 0;
                return checked(n + recurse(n - 1));
            }
            export function sum(n: int32): int32 {
                let value: int32 = 0;
                for (let i: int32 = 1; i <= n; i += 1) value = checked(value + i);
                return value;
            }
            export function width<N extends comptime<uint32>>(): uint32 {
                let values = new uint32[N]();
                values[3] = N;
                return values[3];
            }
        `,
        "main.ts": `
            import { recurse, sum, width } from "./library.js";
            export function early(): int32 { return comptime(sum(6)) + comptime(recurse(6)); }
            export function live(n: int32): int32 { return sum(n) + recurse(n); }
            export function small(): uint32 { return width<4>(); }
            export function large(): uint32 { return width<8>(); }
        `,
    };
    const names = ["early", "live", "small", "large"];
    exercise(
        compile(files, { names }),
        `
        assert.equal(api.early(), 42);
        assert.equal(api.live(6), 42);
        assert.equal(api.live(4), 20);
        assert.equal(api.small(), 4);
        assert.equal(api.large(), 8);
    `,
    );
    files["main.ts"] = files["main.ts"].replace("width<4>", "width<3>");
    compile(files, { names, reject: /library\.ts:\d+:\d+ INDEX01[\s\S]*related main\.ts:\d+:\d+/ });
});

test("ordinary calls and user operators only fault when reached, even when they return constants", () => {
    const source = cases["lazy-faults-constants"].source;
    exercise(
        compile({ "main.ts": source }, { names: ["shift", "index", "skip"] }),
        `
        for (const flag of [true, false]) {
            assert.throws(() => api.index(flag), {category:"Bounds", operation:"Index"});
            assert.throws(() => api.shift(flag), {category:"ShiftRange", operation:"ShiftLeft"});
        }
        assert.equal(api.skip(false), 42);
        assert.throws(() => api.skip(true), {category:"ShiftRange"});
    `,
    );
});

test("a nullable Unknown in a field keeps an absent payload distinct from the empty arm", () => {
    const source = `
        class Box {
            value: Unknown | null;
            constructor(n: int32) { this.value = n === 0 ? null : n === 1 ? Unknown.from(null) : Unknown.from("ok"); }
        }
        export function field(n: int32): string {
            const box = new Box(n);
            if (box.value === null) return "empty";
            return box.value.isAbsent() ? "present" : box.value.asString() ?? "other";
        }
        export function lookup(): int32 {
            let table = new Map<string, int32>();
            table.set("one", 1);
            table.get("missing");
            table.get("one");
            return table.get("one") ?? 0;
        }
    `;
    exercise(
        compile({ "main.ts": source }, { names: ["field", "lookup"] }),
        `
        assert.deepEqual([api.field(0), api.field(1), api.field(2)], ["empty", "present", "ok"]);
        assert.equal(api.lookup(), 1);
    `,
    );
});
