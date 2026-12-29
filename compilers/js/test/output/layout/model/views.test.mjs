import assert from "node:assert/strict";
import { test } from "node:test";
import { checked, run } from "../../../support/source.mjs";

const counter = {
    rules: { next: { fails: false, reenters: false, requires: "nothing", thread: "any", inputs: [] } },
    provided: "export const calls = []; export function next() { calls.push(1); return calls.length; }",
};
const next = "declare function next(): int32;";

test("a test of a place without arms is answered by its type", async () => {
    const { api, locate } = await run(
        next +
            `
        export function same(n: int32): boolean { return is<int32>(n); }
        export function other(n: int32): boolean { return is<string>(n); }
        export function sameCall(): boolean { return is<int32>(next()); }
        export function otherCall(): boolean { return is<string>(next()); }`,
        counter,
    );
    assert.deepEqual([api.same(1), api.other(1), api.sameCall(), api.otherCall()], [true, false, true, false]);
    const { calls } = await import(locate("../provided.mjs"));
    assert.equal(calls.length, 2);
});

test("a test that names no arm is false, and its value is still computed", async () => {
    const { api, locate } = await run(
        next +
            `
        type Plain = int32 | string;
        type Tagged = int32 | float64 | string;
        function plainNext(): Plain { return next(); }
        function taggedNext(): Tagged { return next(); }
        export function plain(x: Plain): boolean { return is<boolean>(x); }
        function absent(x: Tagged): boolean { return is<boolean>(x); }
        export function tagged(n: int32): boolean { return absent(n); }
        export function plainCall(): boolean { return is<boolean>(plainNext()); }
        export function taggedCall(): boolean { return is<boolean>(taggedNext()); }`,
        counter,
    );
    assert.deepEqual([api.plain(1), api.tagged(1), api.plainCall(), api.taggedCall()], [false, false, false, false]);
    const { calls } = await import(locate("../provided.mjs"));
    assert.equal(calls.length, 2);
});

test("a value gets the tag of its arm, also from a union without tags", async () => {
    const { api } = await run(`
        type Wide = int32 | float64 | string | null;
        type Pixel = { red: int32, blue: int32 };
        class Box { value: Wide; constructor(x: owned<Wide>) { this.value = move(x); } }
        export function whole(n: int32): Box { return new Box(n); }
        export function word(s: string): Box { return new Box(s); }
        export function each(x: owned<int32 | string | null>): Box { return new Box(move(x)); }
        export function same(p: owned<Pixel>): Pixel | null { return move(p); }`);
    const { tag } = api.whole(4).value;
    assert.ok(Number.isInteger(tag));
    assert.deepEqual(api.whole(4).value, { tag, value: 4 });
    assert.deepEqual(
        [api.each(4).value, api.each("a").value, api.each(null).value],
        [{ tag, value: 4 }, api.word("a").value, null],
    );
    assert.equal(api.word("a").value.value, "a");
    assert.notEqual(api.word("a").value.tag, tag);
    const one = { red: 1, blue: 2 };
    assert.equal(api.same(one), one);
});

test("a union with tags is computed once if its value comes from a call", async () => {
    const { api, locate } = await run(
        next +
            `
        function word(): int32 | string { return next() === 2 ? "a" : "b"; }
        function take(first: int32, value: int32 | float64 | string): int32 {
            if (is<string>(value) && value === "a") return first;
            return 0;
        }
        export function make(): int32 { return take(next(), word()); }`,
        counter,
    );
    assert.equal(api.make(), 1);
    assert.equal((await import(locate("../provided.mjs"))).calls.length, 2);
});

const draw = "interface Shape { draw(by: int32): int32; }";
const shapes =
    draw +
    `
    class Circle implements Shape {
        size: int32;
        constructor(size: int32) { this.size = size; }
        draw(by: int32): int32 { return this.size + by; }
    }
    class Square implements Shape {
        size: int32;
        constructor(size: int32) { this.size = size; }
        draw(by: int32): int32 { return this.size + 100; }
    }`;
const call = "export function call(it: Shape, by: int32): int32 { return it.draw(by); }";

test("a call through an interface finds the function in the table of the class", async () => {
    const { api, text } = await run(
        shapes +
            call +
            `
        export function show0(it: Circle, by: int32): int32 { return call(it, by); }
        export function show1(it: Square, by: int32): int32 { return call(it, by); }`,
    );
    assert.deepEqual([api.show0({ size: 3 }, 4), api.show1({ size: 3 }, 4)], [7, 103]);
    assert.match(text, /function Circle_view\(value\) \{\n    this\.value = value;\n\}/);
    assert.match(text, /Circle_view\.prototype = \{ \$m0: draw\w*, release: null \};/);
    assert.match(text, /(\$?\w+)\.\$m0\(\1\.value, /);
});

test("R465: a call through an interface that no class has is emitted and never runs", async () => {
    const { api, text } = await run(draw + call);
    assert.equal(typeof api.call, "function");
    assert.match(text, /\.\$m0\(/);
});

test("an interface value that a function returns is computed once", async () => {
    const { api } = await run(
        next +
            shapes +
            `
        function make(): Shape { return new Circle(next()); }
        export function all(): int32[2] { return [next(), make().draw(100)]; }`,
        counter,
    );
    assert.deepEqual([...api.all()], [1, 102]);
    assert.deepEqual([...api.all()], [3, 104]);
});

test("the names in a table are different, and none is release", async () => {
    const { api, text } = await run(`
        interface Lock { release(): int32; value(): int32; step(): int32; then(): int32; }
        class Key implements Lock {
            release(): int32 { return 1; }
            value(): int32 { return 2; }
            step(): int32 { return 3; }
            then(): int32 { return 4; }
        }
        function parts(x: Lock): int32[4] { return [x.release(), x.value(), x.step(), x.then()]; }
        export function all(): int32[4] { return parts(new Key()); }`);
    assert.deepEqual([...api.all()], [1, 2, 3, 4]);
    assert.match(text, /\{ \$m0: release\w*, \$m1: value\w*, \$m2: step\w*, \$m3: then\w*, release: null \}/);
});

test("an interface with a loan in a field replaces the right element or local", async () => {
    const { api, text } = await run(`
        type Pixel = { red: int32, blue: int32 };
        interface Holder { replace(this: mut<this>, p: Pixel): void; }
        class PixelRef implements Holder {
            at: mut<Pixel>;
            constructor(p: mut<Pixel>) { this.at = p; }
            replace(this: mut<PixelRef>, p: Pixel): void { this.at = p.clone(); }
        }
        function update(it: mut<Pixel>, next: Pixel): void {
            let h: Holder = new PixelRef(it);
            h.replace(next);
        }
        export function change(row: mut<Pixel[2]>, i: uint32, next: Pixel): Pixel {
            let own = row[i].clone();
            update(row[i], next);
            update(own, next);
            return move(own);
        }`);
    const added = { red: 9, blue: 9 };
    for (const index of [0, 1]) {
        const list = [
                { red: 1, blue: 1 },
                { red: 2, blue: 2 },
            ],
            expected = structuredClone(list);
        expected[index] = added;
        assert.deepEqual(api.change([list], 0, index, added), added);
        assert.deepEqual(list, expected);
    }
    assert.match(text, /\.at_key/);
    assert.doesNotMatch(text, /this\.key = key;/);
});

test("a new mutable interface from a class loan is invalid even without a replacing method", async () => {
    await assert.rejects(
        checked(
            shapes +
                `
        function change(s: mut<Shape>): void {}
        export function invalid(x: mut<Circle>): void { change(x); }`,
        ),
        /src\/entry\.ts:\d+:\d+ ACCESS02/,
    );
});

test("an interface that owns its value sees the value that replaces it", async () => {
    for (const several of [false, true]) {
        const { api, text } = await run(`
            interface Seen { replace(this: mut<this>, from: owned<Pixel>): void; red(): int32; }
            class Pixel implements Seen {
                n: int32;
                constructor(n: int32) { this.n = n; }
                replace(this: mut<Pixel>, from: owned<Pixel>): void { set(this, move(from)); }
                red(): int32 { return this.n; }
            }
            function set(to: mut<Pixel>, from: owned<Pixel>): void { to = move(from); }
            function see(x: Seen): int32 { return x.red(); }
            export function read(x: Pixel): int32 { return see(x); }
            export function run(first: owned<Pixel>, next: owned<Pixel>): int32 {
                let shown: Seen = move(first);
                const before = shown.red();
                shown.replace(move(next));
                return before + shown.red();
            }
            ${several ? "export function other(row: mut<Pixel[1]>, i: uint32, value: owned<Pixel>): void { row[i].replace(move(value)); }" : ""}`);
        assert.equal(api.run({ n: 1 }, { n: 20 }), 21);
        assert.equal(api.read({ n: 17 }), 17);
        assert.match(text, /([\w$]+(?:\[0\])?)\.\$m0\(\1, "value", /);
        assert.doesNotMatch(text, /this\.key = key;/);
        if (several) {
            const list = [{ n: 1 }];
            api.other([list], 0, 0, { n: 8 });
            assert.deepEqual(list, [{ n: 8 }]);
        }
    }
});

test("a write into the arm of a union without tags changes the variable", async () => {
    const { api } = await run(`
        export function run(n: int32 | string): int32 {
            let value = n.clone();
            if (is<int32>(value)) { value = 7; return value; }
            return 0;
        }`);
    assert.equal(api.run(4), 7);
    assert.equal(api.run("four"), 0);
});
