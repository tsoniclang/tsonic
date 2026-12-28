import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { run } from "../../support/source.mjs";
import { Failure } from "../../../dist/runtime/fault.mjs";
import * as list from "../../../dist/runtime/bytes.mjs";
import * as library from "../../../dist/runtime/library.mjs";
import * as maps from "../../../dist/runtime/map.mjs";
import * as patterns from "../../../dist/runtime/pattern.mjs";
import { createPattern } from "../../../dist/runtime/pattern-text.mjs";
import * as place from "../../../dist/runtime/position.mjs";
import { checkPart, exchange, joinPart } from "../../../dist/runtime/slice.mjs";
import { expandBFloat, roundBFloat } from "../../../dist/runtime/round.mjs";
import * as text from "../../../dist/runtime/text.mjs";
import { random } from "../../output/generate.mjs";

// The tests of the frontend have the text of a number, worked out with whole numbers.
const { halves, shortestText } = await import(new URL("../test/cases/shortest.mjs", import.meta.resolve("@tsonic/host/build")));

const site = { packageInstance: "project", source: "main.ts" }, at = ["Operation", site, 1, 2];
const numbers = seed => { const source = random(seed); return count => source.below(count); };
const fails = (category, call) => assert.throws(call, error => error instanceof Failure && error.category === category && error.operation === "Operation" && error.end === 2);


test("a list of bytes does what an array of numbers does", () => {
    const next = numbers(7), bytes = list.makeBytes(new Uint8Array(0)); let model = [];
    for (let step = 0; step < 20_000; step += 1) {
        const value = next(256), pick = next(23);
        if (pick < 10) { list.addByte(bytes, value); model.push(value); }
        else if (pick < 13) assert.equal(list.popByte(bytes), model.pop() ?? null);
        else if (pick < 16 && model.length > 0) { const index = next(model.length); assert.equal(list.removeByte(bytes, index), model.splice(index, 1)[0]); }
        else if (pick === 16) list.reserveBytes(bytes, next(300));
        else if (pick === 17) { const count = next(200); list.resizeBytes(bytes, count, value); model = Array.from({ length: count }, (_, index) => model[index] ?? value); }
        else if (pick === 18) { const index = next(model.length + 1); list.insertByte(bytes, index, value); model.splice(index, 0, value); }
        else if (pick === 19) {
            const more = Uint8Array.from({ length: next(60) }, () => next(256)), start = next(more.length + 1), count = next(more.length - start + 1);
            list.appendBytes(bytes, more, start, count);
            model.push(...more.subarray(start, start + count));
        } else if (pick === 20 && next(20) === 0) { list.clearBytes(bytes); model = []; }
        if (step % 50 === 0) assert.deepEqual([...bytes.data.subarray(0, bytes.count)], model);
        assert.equal(bytes.count, model.length);
    }
    assert.throws(() => list.resizeBytes(bytes, 2 ** 53, 0), RangeError);
    assert.deepEqual([bytes.count, [...bytes.data.subarray(0, bytes.count)]], [model.length, model]);
});

test("a full byte list terminates before add, insert or append can exceed uint32", () => {
    const runtime = new URL("../../../dist/runtime/bytes.mjs", import.meta.url);
    for (const [operation, last = operation] of [
        ["addByte(list, 7)"], ["insertByte(list, list.count, 7)"], ["appendBytes(list, one, 0, 1)"],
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
        const result = spawnSync(process.execPath, ["--max-old-space-size=128", "--input-type=module", "-e", source],
            { timeout: 15_000, encoding: "utf8" });
        assert.equal(result.status, 1, operation + ": " + result.stderr);
        assert.equal(result.stdout, "4294967295 7", operation);
        assert.equal(result.stderr, "", operation);
    }
});

test("bytes for a library are a copy in a plain Uint8Array", () => {
    const shared = Buffer.from("abcdef").subarray(1, 5), copy = list.copyPart(shared, 1, 3);
    shared.fill(0);
    assert.deepEqual([copy.constructor, copy.byteOffset, [...copy]], [Uint8Array, 0, [99, 100]]);
});

test("equal exchange indices are checked and cause no writes", () => {
    const data = Object.freeze([3, 4]);
    exchange(data, 1, 1, 0, 0, ...at);
    fails("Bounds", () => exchange(data, 1, 1, 1, 1, ...at));
});

test("a reversed part reports order even with out-of-range endpoints", () => {
    for (const [from, to] of [[0, 0], [0, 4], [4, 4], [2, 3]]) checkPart(4, from, to, ...at);
    for (const [from, to] of [[0, 5], [5, 5]]) fails("Bounds", () => checkPart(4, from, to, ...at));
    for (const [from, to] of [[3, 2], [4, 1], [6, 5], [5, 4]]) fails("Order", () => checkPart(4, from, to, ...at));
    const data = ["a", "b", "c"];
    assert.deepEqual([[0, 3], [1, 2], [3, 0]].map(([start, count]) => joinPart({ data, start, count }, "-")), ["a-b-c", "b-c", ""]);
});

test("a map keeps the order of the first insertion", () => {
    const { entry, get, put, replace, take } = maps, map = new Map(), released = [];
    for (const [key, value] of [["a", 1], ["b", 2], ["a", 3]]) put(map, key, value, old => { released.push(old); });
    assert.deepEqual([released, replace(map, "c", 5), replace(map, "c", 6), take(map, "none"), get(map, "none"), get(map, "c")], [[1], undefined, 5, undefined, undefined, 6]);
    entry(map, "b", ...at).value += 5;
    assert.deepEqual([...map.values()], [{ key: "a", value: 3 }, { key: "b", value: 7 }, { key: "c", value: 6 }]);
    assert.equal(take(map, "a"), 3);
    put(map, "a", null, null);
    assert.deepEqual([[...map.keys()], replace(map, "a", 1)], [["b", "c", "a"], null]);
    fails("Key", () => entry(map, "none", ...at));
    const set = new Set();
    assert.deepEqual([maps.include(set, 1), maps.include(set, 1), set.size], [true, false, 1]);
});

test("a map is complete after a release that fails, and empty after a clearing that fails", () => {
    const map = new Map(), seen = [], release = value => { seen.push([value, map.size]); if (value !== 2) throw new Error("release " + value); };
    maps.put(map, "a", 1, release);
    assert.throws(() => maps.put(map, "a", 2, release), /release 1/);
    assert.equal(maps.get(map, "a"), 2);
    for (const [key, value] of [["b", 3], ["c", 4], ["d", 2]]) maps.put(map, key, value, release);
    seen.length = 0;
    assert.throws(() => maps.clearMap(map, release), /release 3/);
    assert.deepEqual([seen, map.size], [[[2, 3], [4, 2], [3, 1], [2, 0]], 0]);
});

test("a map and a set use native iteration, including when empty", async () => {
    const { api, text } = await run(`
        export function read(empty:boolean):string {
            let m=new Map<string,string>(); let s=new Set<string>();
            if(!empty){m.set("a","b");s.add("x");s.add("y");}
            let seen="";
            for(const e of m) seen+=e.key+e.value;
            for(const key of s) seen+=key;
            return seen;
        }`);
    assert.equal(api.read(true), "");
    assert.equal(api.read(false), "abxy");
    assert.doesNotMatch(text, /\b(?:first|following|Cursor)\b/);
    assert.equal("first" in maps || "following" in maps, false);
});

const spans = (pattern, text) => Array.from(patterns.matches(pattern, text), match => [patterns.matchStart(match).at, patterns.matchEnd(match).at]);

test("an empty match goes on by one character", () => {
    assert.deepEqual(spans(/(?:)/dgu, "a😀"), [[0, 0], [1, 1], [3, 3]]);
    assert.deepEqual(spans(/x*/dgu, "axxb"), [[0, 0], [1, 3], [3, 3], [4, 4]]);
    assert.equal(patterns.swapAll("😀", /(?:)/dgu, "-"), "-😀-");
});

// The methods of JavaScript give the same, except for the groups in `split` and `$` in a new text.
test("the operations of a pattern agree with those of JavaScript", () => {
    const next = numbers(17), sources = ["a", "(?:)", "a*", "(a)|b", "b?", "^", "$", "\\b", "(?<=a)b", "(?=😀)", ".", "[^a]+", "^(a?){2}b$", "(a(b)?)+", "^(?:|a)*$", "\\1(a)"];
    for (let step = 0; step < 4000; step += 1) {
        const text = Array.from({ length: next(7) }, () => ["a", "b", "😀", "\n", " "][next(5)]).join(""), source = sources[next(sources.length)];
        const flags = "dg" + (next(2) ? "i" : "") + (next(2) ? "m" : "") + "u", own = new RegExp(source, flags), other = new RegExp(source, flags), once = new RegExp(source, flags.replace("g", ""));
        const name = JSON.stringify([source, flags, text]);
        assert.deepEqual([...patterns.matches(own, text)], [...text.matchAll(other)], name);
        assert.equal(patterns.search(own, text, 0) !== null, once.test(text), name);
        assert.equal(patterns.swap(text, own, "$&"), text.replace(once, () => "$&"), name);
        assert.equal(patterns.swapAll(text, own, "<$1>"), text.replaceAll(other, () => "<$1>"), name);
        assert.equal(patterns.rewrite(text, own, match => match[0] + "!"), text.replace(once, all => all + "!"), name);
        assert.equal(patterns.rewriteAll(text, own, match => match.index + match[0]), text.replaceAll(other, (all, ...rest) => rest.find(value => typeof value === "number") + all), name);
        const free = new RegExp(source.replace(/^\(a\)/, "a").replace("(a(b)?)", "(?:a(?:b)?)").replace("(a?)", "(?:a?)"), flags);
        if (!source.includes("\\1")) assert.deepEqual(patterns.divide(text, own), text.split(free), name);
    }
});

test("a match gives its groups by number and by name", () => {
    const match = patterns.search(/(?<first>a)(?<none>x)?|(?<=(b))c/dgu, "😀a", 0);
    assert.deepEqual([patterns.groupText(match, 0, ...at), patterns.groupText(match, 2, ...at), patterns.namedText(match, "first", ...at), patterns.namedText(match, "none", ...at)], ["a", null, "a", null]);
    assert.deepEqual([patterns.groupStart(match, 1, ...at).at, patterns.groupEnd(match, 1, ...at).at, patterns.namedStart(match, "none", ...at), patterns.namedEnd(match, "first", ...at).at], [2, 3, null, 3]);
    for (const wrong of [() => patterns.groupText(match, 4, ...at), () => patterns.groupStart(match, 9, ...at), () => patterns.namedText(match, "constructor", ...at), () => patterns.namedEnd(patterns.search(/a/dgu, "a", 0), "a", ...at)]) fails("Group", wrong);
    const behind = patterns.search(/(?<=(a))b/dgu, "ab", 0);
    assert.deepEqual([behind.index, patterns.groupStart(behind, 1, ...at).at], [1, 0]);
});

test("one pattern serves searches in turns, and one that a function stopped", () => {
    const pattern = /\d/dgu, one = patterns.matches(pattern, "1 2 3"), two = patterns.matches(pattern, "4 5");
    assert.deepEqual([one, two, one, two, one].map(search => search.next().value[0]), ["1", "4", "2", "5", "3"]);
    assert.equal(patterns.rewriteAll("1 2", pattern, match => patterns.rewriteAll("3 4", pattern, inner => inner[0] + match[0])), "31 41 32 42");
    assert.throws(() => patterns.rewriteAll("1 2", pattern, () => { throw new Error("own"); }), /own/);
    assert.equal(patterns.search(pattern, "7", 0) !== null, true);
});

test("a pattern from a text follows the reader of the language", () => {
    assert.deepEqual([createPattern("a.", "is"), createPattern("", null)].map(String), ["/a./dgisu", "/(?:)/dgu"]);
    for (const [text, flags] of [["(", null], ["(?i:a)", null], ["(?<a>x)|(?<a>y)", null], ["a", "g"], ["a", "ii"]]) assert.throws(() => createPattern(text, flags), error => error instanceof Failure && !/Invalid/.test(error.message));
});

const characters = ["a", "Z", "0", " ", "é", "\u0085", "\ufeff", "\u2003", "\ud7ff", "\ue000", "\uffff", "\u{10000}", "\u{1f600}", "\u{10ffff}"];
const write = next => Array.from({ length: next(7) }, () => characters[next(characters.length)]).join("");

test("both byte counting paths agree with encoded UTF-8 at the length boundary", () => {
    const encoder = new TextEncoder();
    for (const length of [14, 15, 16, 17, 18, 100_000]) {
        for (const tail of ["a", "é", "水", "🙂", "é水🙂"]) {
            const value = "a".repeat(length - tail.length) + tail;
            assert.equal(text.countBytes(value), encoder.encode(value).length);
        }
    }
});

test("texts are compared, counted and cut by characters", () => {
    const next = numbers(11), codes = value => Array.from(value, one => one.codePointAt(0));
    const compare = (a, b) => { for (const [index, code] of a.entries()) if (code !== b[index]) return b[index] === undefined || code > b[index] ? 1 : -1; return a.length === b.length ? 0 : -1; };
    for (let step = 0; step < 20_000; step += 1) {
        const a = write(next), b = write(next);
        assert.equal(text.compareText(a, b), compare(codes(a), codes(b)));
        assert.deepEqual([text.countCharacters(a), text.countBytes(a)], [codes(a).length, Buffer.byteLength(a)]);
        assert.equal(text.trimText(a), a.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, ""));
        const bytes = text.encodeText(a);
        assert.equal(text.decodeText({ ...bytes, start: 0 }), a);
    }
    for (let unit = 0; unit < 0x10000; unit += 1) {
        const one = String.fromCharCode(unit);
        assert.equal(text.trimText(one) === "", /\p{White_Space}/u.test(one), unit.toString(16));
    }
    assert.equal(text.decodeText({ data: new Uint8Array([0xc3, 0x28]), start: 0, count: 2 }), null);
    assert.equal(text.decodeText({ data: new Uint8Array([0xc3, 0x28]), start: 1, count: 1 }), "(");
    assert.deepEqual([0x41, 0x1f600, 0xd800, 0xdfff, 0x110000].map(text.textOfCode), ["A", "\u{1f600}", null, null, null]);
    assert.deepEqual(text.splitText("a,b,", ",", ...at), ["a", "b", ""]);
    fails("Separator", () => text.splitText("a", "", ...at));
});

// The number of a pattern of bits, and the nearest float32 to digits * 10^scale by exact arithmetic.
const view = new DataView(new ArrayBuffer(8));
const single = bits => { view.setUint32(0, bits); return view.getFloat32(0); };
function exact(value) {
    let shift = 0n;
    while (!Number.isInteger(value)) { value *= 2; shift += 1n; }
    return [BigInt(value), 1n << shift];
}
function nearest(digits, scale) {
    const top = digits * (scale > 0 ? 10n ** BigInt(scale) : 1n), bottom = scale < 0 ? 10n ** BigInt(-scale) : 1n;
    let low = 0, high = 0x7f800000;
    // The largest float32 that is not above the number.
    while (high - low > 1) {
        const middle = (low + high) >>> 1, [a, b] = exact(single(middle));
        if (a * bottom <= top * b) low = middle; else high = middle;
    }
    const [a, b] = exact(single(low)), [c, d] = high === 0x7f800000 ? [2n ** 128n, 1n] : exact(single(high)), below = (top * b - a * bottom) * d, above = (c * bottom - top * d) * b;
    return single(below < above || (below === above && low % 2 === 0) ? low : high);
}

test("a float32 is read with one rounding, and written with the fewest digits", () => {
    const next = numbers(13);
    for (let step = 0; step < 3_000; step += 1) {
        const digits = BigInt(next(2 ** 31)) * BigInt(next(2 ** 31) + 1), scale = next(80) - 60, value = nearest(digits, scale);
        assert.equal(text.readSingle(digits + "e" + scale), value === Infinity ? null : value, digits + "e" + scale);
    }
    // Between two float32, and the smallest step to each side of the middle, which a float64 cannot see.
    for (let step = 0; step < 500; step += 1) {
        const low = 0x3f000000 + next(0x1000000), [a, b] = exact(single(low)), [c, d] = exact(single(low + 1)), top = a * d + c * b, bottom = 2n * b * d;
        const places = 60n, digits = top * 10n ** places / bottom;
        assert.equal(top * 10n ** places % bottom, 0n);
        for (const by of [-1n, 0n, 1n]) assert.equal(text.readSingle(digits + by + "e-60"), nearest(digits + by, -60));
    }
    for (const [source, value] of [["3.4028235677973367e38", null], ["3.4028235677973366e38", 3.4028234663852886e38], ["1e39", null], ["1e-60", 0], ["-1e-60", -0], ["7e-46", 0], ["7.1e-46", 1.401298464324817e-45]]) {
        assert.ok(Object.is(text.readSingle(source), value), source);
    }
    const check = value => {
        const shown = text.showSingle(value), found = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(shown), all = found[1] + (found[2] ?? "");
        assert.equal(text.readSingle(shown), value, shown);
        const plain = all.replace(/^0+/, "").replace(/0+$/, ""), count = plain.length;
        assert.equal(shown, shortestText("single", value));
        if (count === 1) return;
        // No text with one digit less gives this number.
        const [, head, tail = "", power] = /^(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(value.toExponential(20)), cut = BigInt((head + tail).slice(0, count - 1)), scale = Number(power) - (count - 2);
        for (const by of [-1n, 0n, 1n, 2n]) if (cut + by > 0n) assert.notEqual(nearest(cut + by, scale), value, shown);
    };
    for (let step = 0; step < 1_500; step += 1) { check(single(1 + next(0x7f7fffff))); check(single(0x3a000000 + next(0x10000000))); check(Math.fround(next(100_000) / 1000)); }
    for (let power = 0; power < 255; power += 1) check(single(Math.max(1, power << 23)));
    for (let power = 0; power < 23; power += 1) check(single(1 << power));
    // In the middle between two texts with equally many digits.
    const middle = [...halves("single", 40)];
    assert.ok(middle.length > 1_000);
    for (const value of middle) for (const signed of [value, -value]) assert.equal(text.showSingle(signed), shortestText("single", signed));
    for (let step = 0; step < 100_000; step += 1) {
        const value = single(next(0x7f800000));
        if (value !== 0) assert.equal(text.showSingle(value), shortestText("single", value));
    }
    for (const value of halves("double", 40)) assert.equal(text.showDouble(value), shortestText("double", value));
    assert.deepEqual([0, -0, 0.1, NaN, -Infinity].map(value => text.showSingle(Math.fround(value))), ["0", "-0", "0.1", "NaN", "-Infinity"]);
    assert.deepEqual([-0, 1e21, 0.1].map(text.showDouble), ["-0", "1e+21", "0.1"]);
});

test("numbers are read only if the whole text is one that fits", () => {
    const whole = source => text.readInteger(source, -128, 127), wide = source => text.readWide(source, -(2n ** 63n), 2n ** 63n - 1n);
    assert.deepEqual(["0", "-0", "+7", "007", "-128", "127"].map(whole), [0, 0, 7, 7, -128, 127]);
    assert.ok(Object.is(whole("-0"), 0));
    for (const source of ["", " 1", "1 ", "1.0", "1e1", "0x1", "128", "-129", "+", "--1", "1_0", "٣", "9".repeat(400)]) assert.equal(whole(source), null, source);
    assert.deepEqual(["9223372036854775807", "-9223372036854775808", "-0", "0".repeat(50) + "5"].map(wide), [2n ** 63n - 1n, -(2n ** 63n), 0n, 5n]);
    for (const source of ["9223372036854775808", "-9223372036854775809", "", "1n", "0x1", "9".repeat(100_000)]) assert.equal(wide(source), null, source.slice(0, 30));
    assert.deepEqual(["1.5", "+1e3", "-2.5E-1", "5e-324", "1e-400"].map(text.readDouble), [1.5, 1000, -0.25, 5e-324, 0]);
    assert.ok(Object.is(text.readDouble("-0"), -0));
    for (const source of ["", ".5", "1.", "1e", "NaN", "Infinity", "1e400", " 1", "0x10", "1,5"]) assert.deepEqual([text.readDouble(source), text.readSingle(source)], [null, null], source);
});

test("a host string with isolated surrogates still has bounded positions", () => {
    for (const text of ["\ud800", "\udc00", "\ud800x", "x\udc00", "\ud800\ud800", "\udc00\udc00"]) {
        const first = place.startOf(text);
        const end = place.endOf(text);
        assert.equal(place.nextPlace(first).at, 1);
        assert.equal(place.previousPlace(end).at, text.length - 1);
        assert.equal(place.placeAt(text, 1).at, 1);
        assert.equal(place.nextPlace(end), null);
        assert.equal(place.codeAt(end), null);
    }
});

test("a position moves over whole characters and belongs to its text", () => {
    const source = "a\u{1f600}é\u{1f600}", places = [place.startOf(source)], codes = [];
    for (let next; (next = place.nextPlace(places.at(-1))) !== null;) { codes.push(place.codeAt(places.at(-1))); places.push(next); }
    assert.deepEqual([places.map(one => one.at), codes], [[0, 1, 3, 4, 6], [97, 0x1f600, 0xe9, 0x1f600]]);
    assert.deepEqual([place.codeAt(places[4]), place.previousPlace(places[0]), place.endOf(source).at], [null, null, 6]);
    assert.deepEqual(places.slice(1).map(one => place.previousPlace(one).at), [0, 1, 3, 4]);
    assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(at => place.placeAt(source, at)?.at ?? null), [0, 1, null, 3, 4, null, 6, null]);
    assert.deepEqual([place.findText(source, "\u{1f600}", 0).at, place.findText(source, "\u{1f600}", 2).at, place.findLast(source, "\u{1f600}").at, place.findText(source, "x", 0), place.findLast(source, "x")], [1, 4, 4, null, null]);
    assert.deepEqual([place.afterText(places[1], "\u{1f600}é").at, place.afterText(places[1], "a")], [4, null]);
    assert.equal(place.sliceText(source, 1, 4, ...at), "\u{1f600}é");
    fails("Order", () => place.sliceText(source, 4, 1, ...at));
    assert.equal(place.placeIn(["a\u{1f600}", "é\u{1f600}"].join(""), places[2], ...at), 3);
    fails("Foreign", () => place.placeIn("b", places[0], ...at));
});

test("values of a library are checked where they come in", () => {
    assert.equal(library.textFrom("a\u{1f600}"), "a\u{1f600}");
    assert.throws(() => library.textFrom("a\ud800"), /surrogate/);
    const own = new TypeError("own"), hostile = { toString() { throw new Error("no"); } }, getter = new Error("x");
    Object.defineProperty(getter, "message", { get: () => "computed" });
    const snapshot = library.errorFrom(own);
    own.message = "changed";
    assert.equal(snapshot.cause, own);
    assert.equal(snapshot.message, "own");
    assert.equal(library.errorFrom(snapshot), snapshot);
    assert.deepEqual(["text", 5, null, undefined, "\ud800", hostile, Object.create(null), getter, Symbol("s")].map(value => library.errorFrom(value).message),
        ["text", "5", "null", "undefined", "\ufffd", "An error of a library without a text", "An error of a library without a text", "computed", "Symbol(s)"]);
    assert.equal(library.errorFrom(hostile).cause, hostile);
    assert.deepEqual([library.readText("a"), library.readText("\udc00"), library.readText(1), library.readTruth(false), library.readTruth(0)], ["a", null, null, false, null]);
    const byte = value => library.readWhole(value, 0, 255), wide = value => library.readWideWhole(value, -(2n ** 63n), 2n ** 63n - 1n);
    assert.deepEqual([0, 255, 255n].map(byte), [0, 255, 255]);
    for (const value of [-0, 256, 1.5, NaN, Infinity, "1", null, true, {}, 2n ** 70n]) { assert.equal(byte(value), null); if (value !== 256) assert.equal(wide(value), null); }
    assert.deepEqual([5, 2n ** 63n - 1n, -(2 ** 63), 2 ** 63].map(wide), [5n, 2n ** 63n - 1n, -(2n ** 63n), null]);
    assert.deepEqual([0.1, -0, 2n ** 53n + 1n, 2n ** 53n].map(value => library.readFloat(value, Number)), [0.1, -0, null, 2 ** 53]);
    assert.deepEqual([0.1, 0.5, NaN, 2n ** 24n + 1n, 2n ** 24n, "1"].map(value => library.readFloat(value, Math.fround)), [null, 0.5, NaN, null, 2 ** 24, null]);
});

test("the shortest decimal of each finite 16-bit value selects its original bits", () => {
    const view = new DataView(new ArrayBuffer(2));
    for (let word = 0; word < 65536; word++) {
        view.setUint16(0, word);
        const a = view.getFloat16(0), b = expandBFloat(word);
        if (Number.isFinite(a)) assert.equal(text.readHalf(text.showHalf(a)), a);
        if (Number.isFinite(b)) assert.equal(text.readBFloat(text.showBFloat(b)), b);
    }
    assert.equal(text.readHalf("1.00048828125000000001"), 1.0009765625);
    assert.equal(text.readBFloat("1.00390625000000000001"), 1.0078125);
    assert.equal(text.readHalf("65520"), null);
    assert.equal(text.readBFloat("1e39"), null);
    assert.equal(library.readFloat(1.00390625, roundBFloat), null);
    assert.equal(library.readFloat(-0, Math.f16round), -0);
});

test("put ends the old value before installation and retains insertion order on failure", () => {
    const map = new Map(), seen = [];
    maps.put(map, "a", 1, null);
    maps.put(map, "b", 2, null);
    const first = map.get("a");
    assert.throws(() => maps.put(map, "a", 3, old => {
        seen.push([old, first.value]);
        throw new Error("end");
    }), /end/);
    assert.deepEqual(seen, [[1, 1]]);
    assert.equal(map.get("a"), first);
    assert.deepEqual([...map.values()], [{ key: "a", value: 3 }, { key: "b", value: 2 }]);
});

test("part 0 result examples keep literal replacements, omit captures and preserve signed zero", () => {
    assert.equal(patterns.swap("a", /(a)/dgu, "$1"), "$1");
    assert.equal(patterns.swapAll("a", /a/dgu, "$&"), "$&");
    assert.deepEqual(patterns.divide("a,b", /(,)/dgu), ["a", "b"]);
    assert.deepEqual(patterns.divide("aba", /(b)/dgu), ["a", "a"]);
    assert.deepEqual(patterns.divide("😀", /(?:)/dgu), ["😀"]);
    assert.deepEqual(patterns.divide("", /(?:)/dgu), []);
    assert.deepEqual(patterns.divide("", /x/dgu), [""]);
    assert.deepEqual(["+0010", " 1", " 1 ", "1 "].map(value => text.readInteger(value, -128, 127)), [10, null, null, null]);
    assert.deepEqual([-0, 1e-6, 1e-7, 0.00000015].map(text.showDouble), ["-0", "0.000001", "1e-7", "1.5e-7"]);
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
        for (let i = 0; i < n; i++) assert.equal(bytes.data[i], i & 255);
    }
});

test("UTF-8 positions count scalars and reject a foreign text", () => {
    for (const text of ["", "a😀b", "\x7f\u0080\u07ff\u0800\uffff\u{10000}\u{10ffff}"]) {
        let bytes = 0, units = 0;
        assert.equal(place.placeAtByte(text, 0).at, 0);
        for (const scalar of text) {
            const next = bytes + Buffer.byteLength(scalar);
            for (let n = bytes + 1; n < next; n++) assert.equal(place.placeAtByte(text, n), null);
            units += scalar.length;
            const position = place.placeAtByte(text, next);
            assert.equal(position.at, units);
            assert.equal(place.byteOffset(text, position, ...at), next);
            bytes = next;
        }
        assert.equal(place.byteOffset(text, place.startOf(text), ...at), 0);
        assert.equal(place.placeAtByte(text, bytes + 1), null);
    }
    fails("Foreign", () => place.byteOffset("a", place.startOf("b"), ...at));
});
