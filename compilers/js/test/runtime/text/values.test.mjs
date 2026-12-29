import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { Failure } from "../../../dist/runtime/fault.mjs";
import * as list from "../../../dist/runtime/bytes.mjs";
import * as library from "../../../dist/runtime/library.mjs";
import { checkPart, exchange } from "../../../dist/runtime/slice.mjs";
import { expandBFloat, roundBFloat } from "../../../dist/runtime/round.mjs";
import * as text from "../../../dist/runtime/text.mjs";
import { random } from "../../output/generate.mjs";

// The tests of the frontend have the text of a number, worked out with whole numbers.
const { halves, shortestText } = await import(
    new URL("../test/cases/shortest.mjs", import.meta.resolve("@tsonic/host/build"))
);

const site = { packageInstance: "project", source: "main.ts" },
    at = ["Operation", site, 1, 2];
const numbers = seed => {
    const source = random(seed);
    return count => source.below(count);
};
const fails = (category, call) =>
    assert.throws(
        call,
        error =>
            error instanceof Failure &&
            error.category === category &&
            error.operation === "Operation" &&
            error.end === 2,
    );

test("a list of bytes does what an array of numbers does", () => {
    const next = numbers(7),
        bytes = list.makeBytes(new Uint8Array(0));
    let model = [];
    for (let step = 0; step < 20_000; step += 1) {
        const value = next(256),
            pick = next(23);
        if (pick < 10) {
            list.addByte(bytes, value);
            model.push(value);
        } else if (pick < 13) {
            assert.equal(list.popByte(bytes), model.pop() ?? null);
        } else if (pick < 16 && model.length > 0) {
            const index = next(model.length);
            assert.equal(list.removeByte(bytes, index), model.splice(index, 1)[0]);
        } else if (pick === 16) {
            const additional = next(300);
            list.reserveAdditional(bytes, additional);
            assert.ok(bytes.data.length >= model.length + additional);
        } else if (pick === 17) {
            const count = next(200);
            list.resizeBytes(bytes, count, value);
            model = Array.from({ length: count }, (_, index) => model[index] ?? value);
        } else if (pick === 18) {
            const index = next(model.length + 1);
            list.insertByte(bytes, index, value);
            model.splice(index, 0, value);
        } else if (pick === 19) {
            const more = Uint8Array.from({ length: next(60) }, () => next(256)),
                start = next(more.length + 1),
                count = next(more.length - start + 1);
            list.appendBytes(bytes, more, start, count);
            model.push(...more.subarray(start, start + count));
        } else if (pick === 20 && next(20) === 0) {
            list.clearBytes(bytes);
            model = [];
        }
        if (step % 50 === 0) {
            assert.deepEqual([...bytes.data.subarray(0, bytes.count)], model);
        }
        assert.equal(bytes.count, model.length);
    }
    assert.throws(() => list.resizeBytes(bytes, 2 ** 53, 0), RangeError);
    assert.deepEqual([bytes.count, [...bytes.data.subarray(0, bytes.count)]], [model.length, model]);
});

test("a full byte list terminates before add, insert or append can exceed uint32", () => {
    const runtime = new URL("../../../dist/runtime/bytes.mjs", import.meta.url);
    for (const [operation, last = operation] of [
        ["addByte(list, 7)"],
        ["insertByte(list, list.count, 7)"],
        ["appendBytes(list, one, 0, 1)"],
        ["appendBytes(list, one, 0, 0, 1)", "addByte(list, 7)"],
    ]) {
        const source = `
            import { writeSync } from "node:fs";
            import { addByte, insertByte, appendBytes } from "${runtime}";
            const max = 0xffffffff, one = new Uint8Array([7]), data = new Uint8Array(max);
            const list = { data, count: max - 1 };
            ${last};
            writeSync(1, list.count + " " + data[max - 1]);
            try { ${operation}; }
            catch { writeSync(1, " caught"); }
            finally { writeSync(1, " finally"); }
        `;
        const result = spawnSync(process.execPath, ["--max-old-space-size=128", "--input-type=module", "-e", source], {
            timeout: 15_000,
            encoding: "utf8",
        });
        assert.equal(result.status, 1, operation + ": " + result.stderr);
        assert.equal(result.stdout, "4294967295 7", operation);
        assert.equal(result.stderr, "", operation);
    }
});

test("bytes for a library are a copy in a plain Uint8Array", () => {
    const shared = Buffer.from("abcdef").subarray(1, 5),
        copy = list.copyPart(shared, 1, 3);
    shared.fill(0);
    assert.deepEqual([copy.constructor, copy.byteOffset, [...copy]], [Uint8Array, 0, [99, 100]]);
});

test("equal exchange indices are checked and cause no writes", () => {
    const data = Object.freeze([3, 4]);
    exchange(data, 1, 1, 0, 0, ...at);
    fails("Bounds", () => exchange(data, 1, 1, 1, 1, ...at));
});

test("a reversed part reports order even with out-of-range endpoints", () => {
    for (const [from, to] of [
        [0, 0],
        [0, 4],
        [4, 4],
        [2, 3],
    ]) {
        checkPart(4, from, to, ...at);
    }
    for (const [from, to] of [
        [0, 5],
        [5, 5],
    ]) {
        fails("Bounds", () => checkPart(4, from, to, ...at));
    }
    for (const [from, to] of [
        [3, 2],
        [4, 1],
        [6, 5],
        [5, 4],
    ]) {
        fails("Order", () => checkPart(4, from, to, ...at));
    }
});

// The number of a pattern of bits, and the nearest float32 to digits * 10^scale by exact arithmetic.
const view = new DataView(new ArrayBuffer(8));
const single = bits => {
    view.setUint32(0, bits);
    return view.getFloat32(0);
};
function exact(value) {
    let shift = 0n;
    while (!Number.isInteger(value)) {
        value *= 2;
        shift += 1n;
    }
    return [BigInt(value), 1n << shift];
}
function nearest(digits, scale) {
    const top = digits * (scale > 0 ? 10n ** BigInt(scale) : 1n),
        bottom = scale < 0 ? 10n ** BigInt(-scale) : 1n;
    let low = 0,
        high = 0x7f800000;
    // The largest float32 that is not above the number.
    while (high - low > 1) {
        const middle = (low + high) >>> 1,
            [a, b] = exact(single(middle));
        if (a * bottom <= top * b) {
            low = middle;
        } else {
            high = middle;
        }
    }
    const [a, b] = exact(single(low)),
        [c, d] = high === 0x7f800000 ? [2n ** 128n, 1n] : exact(single(high)),
        below = (top * b - a * bottom) * d,
        above = (c * bottom - top * d) * b;
    return single(below < above || (below === above && low % 2 === 0) ? low : high);
}

test("a float32 is written with the fewest digits", () => {
    const next = numbers(13);
    const check = value => {
        const shown = text.showSingle(value),
            found = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(shown),
            all = found[1] + (found[2] ?? "");
        assert.equal(Math.fround(Number(shown)), value, shown);
        const plain = all.replace(/^0+/, "").replace(/0+$/, ""),
            count = plain.length;
        assert.equal(shown, shortestText("single", value));
        if (count === 1) {
            return;
        }
        // No text with one digit less gives this number.
        const [, head, tail = "", power] = /^(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(value.toExponential(20)),
            cut = BigInt((head + tail).slice(0, count - 1)),
            scale = Number(power) - (count - 2);
        for (const by of [-1n, 0n, 1n, 2n]) {
            if (cut + by > 0n) {
                assert.notEqual(nearest(cut + by, scale), value, shown);
            }
        }
    };
    for (let step = 0; step < 1_500; step += 1) {
        check(single(1 + next(0x7f7fffff)));
        check(single(0x3a000000 + next(0x10000000)));
        check(Math.fround(next(100_000) / 1000));
    }
    for (let power = 0; power < 255; power += 1) {
        check(single(Math.max(1, power << 23)));
    }
    for (let power = 0; power < 23; power += 1) {
        check(single(1 << power));
    }
    // In the middle between two texts with equally many digits.
    const middle = [...halves("single", 40)];
    assert.ok(middle.length > 1_000);
    for (const value of middle) {
        for (const signed of [value, -value]) {
            assert.equal(text.showSingle(signed), shortestText("single", signed));
        }
    }
    for (let step = 0; step < 100_000; step += 1) {
        const value = single(next(0x7f800000));
        if (value !== 0) {
            assert.equal(text.showSingle(value), shortestText("single", value));
        }
    }
    for (const value of halves("double", 40)) {
        assert.equal(text.showDouble(value), shortestText("double", value));
    }
    assert.deepEqual(
        [0, -0, 0.1, NaN, -Infinity].map(value => text.showSingle(Math.fround(value))),
        ["0", "-0", "0.1", "NaN", "-Infinity"],
    );
    assert.deepEqual([-0, 1e21, 0.1].map(text.showDouble), ["-0", "1e+21", "0.1"]);
});

test("values of a library are checked where they come in", () => {
    assert.equal(library.textFrom("a\u{1f600}"), "a\u{1f600}");
    assert.throws(() => library.textFrom("a\ud800"), /surrogate/);
    const own = new TypeError("own"),
        hostile = {
            toString() {
                throw new Error("no");
            },
        },
        getter = new Error("x");
    Object.defineProperty(getter, "message", { get: () => "computed" });
    const snapshot = library.errorFrom(own);
    own.message = "changed";
    assert.equal(snapshot.cause, own);
    assert.equal(snapshot.message, "own");
    assert.equal(library.errorFrom(snapshot), snapshot);
    assert.deepEqual(
        ["text", 5, null, undefined, "\ud800", hostile, Object.create(null), getter, Symbol("s")].map(
            value => library.errorFrom(value).message,
        ),
        [
            "text",
            "5",
            "null",
            "undefined",
            "\ufffd",
            "An error of a library without a text",
            "An error of a library without a text",
            "computed",
            "Symbol(s)",
        ],
    );
    assert.equal(library.errorFrom(hostile).cause, hostile);
});

test("the shortest decimal of each finite 16-bit value selects its original bits", () => {
    const view = new DataView(new ArrayBuffer(2));
    for (let word = 0; word < 65536; word++) {
        view.setUint16(0, word);
        const a = view.getFloat16(0),
            b = expandBFloat(word);
        if (Number.isFinite(a)) {
            assert.equal(Math.f16round(Number(text.showHalf(a))), a);
        }
        if (Number.isFinite(b)) {
            assert.equal(roundBFloat(Number(text.showBFloat(b))), b);
        }
    }
});

test("a unique byte list copies only the occupied prefix on geometric growth", () => {
    for (const n of [0, 1, 16, 17, 1000, 65537]) {
        const bytes = list.makeBytes(new Uint8Array(0));
        let copied = 0;
        for (let i = 0; i < n; i++) {
            const before = bytes.data;
            list.addByte(bytes, i & 255);
            if (bytes.data !== before) {
                assert.equal(before.length, i);
                assert.deepEqual(bytes.data.subarray(0, i), before);
                copied += i;
            }
        }
        assert.ok(copied <= 2 * n);
        assert.equal(bytes.count, n);
        for (let i = 0; i < n; i++) {
            assert.equal(bytes.data[i], i & 255);
        }
    }
});
