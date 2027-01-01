// The origins of loans in the output: Mojo infers them wherever the source of the loan is in sight.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { projectsOf } from "../support/emission.mjs";
import { memoryCheck } from "../support/build.mjs";
import { runOutput } from "../support/output.mjs";

const fileOf = source => {
    const { files } = projectsOf({ source }).projects[0];
    return { files, code: files.map(file => file.text).join("\n") };
};

test("an input and a local of a loan type leave the origin to Mojo", () => {
    const source = `
        class Row { readonly n: int32; constructor(n: int32) { this.n = n; } }
        class View {
            readonly row: borrow<Row, row>;
            constructor(row: Row) { this.row = row; }
        }
        function read(view: View, other: Row | null): int32 {
            return view.row.n + (other === null ? 0 : other.n);
        }
        function larger(a: Row, b: Row): int32 {
            const view = new View(a);
            return read(view, b);
        }
        export function main(): void {
            const a = new Row(3);
            const b = new Row(4);
            if (larger(a, b) !== 7) throw new Error("rows");
        }
    `;
    const { files, code } = fileOf(source);
    assert.match(code, /def read\(view: View, var other: Optional\[Pointer\[Row, _\]\]\)/);
    assert.doesNotMatch(code, /UnsafeAnyOrigin/);
    assert.equal(runOutput(files, "inferred-input"), "");
});

test("a choice between two loans for a change returns both of them", () => {
    const source = `
        class Level { n: int32; constructor(n: int32) { this.n = n; } }
        class Levels {
            left: Level;
            right: Level;
            constructor() { this.left = new Level(1); this.right = new Level(2); }
        }
        function choose(levels: mut<Levels>, left: boolean): mut<Level, levels> {
            return left ? levels.left : levels.right;
        }
        export function main(): void {
            let levels = new Levels();
            choose(levels, true).n = 5;
            choose(levels, false).n = 6;
            if (levels.left.n !== 5 || levels.right.n !== 6) throw new Error("levels");
        }
    `;
    const { files, code } = fileOf(source);
    assert.match(code, /def choose\(mut levels: Levels, left: Bool\) -> Pointer\[Level, origin_of\(levels\)\]/);
    assert.equal(runOutput(files, "choice"), "");
});

test("all applications of a class with a type function share one struct", () => {
    const source = `
        class Box<T> { readonly value: T; constructor(value: owned<T>) { this.value = move(value); } }
        class Wrap<T> { readonly value: T; readonly n: int32; constructor(value: owned<T>) { this.value = move(value); this.n = 1; } }
        class Tag<F extends typefn<1>> { readonly item: F<int32>; constructor(item: owned<F<int32>>) { this.item = move(item); } }
        export function main(): void {
            const box = new Tag<Box>(new Box<int32>(3));
            const wrap = new Tag<Wrap>(new Wrap<int32>(4));
            if (box.item.value + wrap.item.value + wrap.item.n !== 8) throw new Error("tags");
        }
    `;
    const { files, code } = fileOf(source);
    assert.equal(code.match(/^struct Tag\b/gm)?.length, 1);
    assert.match(code, /^struct Tag\[ItemStorage: /m);
    assert.equal(runOutput(files, "type-function"), "");
});

const counters = `
    class Count {
        n: int32;
        constructor(n: int32) { this.n = n; }
    }
    function advance(left: mut<Count>, right: mut<Count>): void {
        left.n += 1;
        right.n += 2;
    }
    class Pair {
        left: mut<Count, left>;
        right: mut<Count, right>;
        constructor(left: mut<Count>, right: mut<Count>) {
            this.left = left;
            this.right = right;
        }
        apply(this: mut<Pair>): void { advance(this.left, this.right); }
    }
`;

function changeParameters(code, type) {
    const header = code.split("\n").find(line => line.startsWith("struct " + type + "["));
    assert.ok(header, "Missing " + type + " in " + code);
    return [...header.matchAll(/(\w+): Origin\b/g)].map(match => match[1]);
}

test("nested copies of the same field layout keep four independent origins", () => {
    const source =
        counters +
        `
        class Both {
            first: origins<Pair, first>;
            second: origins<Pair, second>;
            constructor(first: owned<Pair>, second: owned<Pair>) {
                this.first = move(first);
                this.second = move(second);
            }
            apply(this: mut<Both>): void {
                advance(this.first.left, this.second.left);
                advance(this.first.right, this.second.right);
            }
        }
        export function main(): void {
            let a = new Count(0); let b = new Count(1);
            let c = new Count(2); let d = new Count(3);
            {
                let both = new Both(new Pair(a,b), new Pair(c,d));
                both.apply();
            }
            if (a.n !== 1 || b.n !== 2 || c.n !== 4 || d.n !== 5) throw new Error("nested");
        }
    `;
    const { files, code } = fileOf(source);
    assert.deepEqual(changeParameters(code, "Pair"), ["left_origin", "right_origin"]);
    assert.deepEqual(changeParameters(code, "Both"), [
        "first_left_origin",
        "first_right_origin",
        "second_left_origin",
        "second_right_origin",
    ]);
    assert.match(code, /var first: Pair\[Self\.first_left_origin, Self\.first_right_origin\]/);
    assert.match(code, /var second: Pair\[Self\.second_left_origin, Self\.second_right_origin\]/);
    assert.equal(runOutput(files, "nested-mutable-origins"), "");
});

test("the shorter alternative reuses the first position of a union", () => {
    const source =
        counters +
        `
        class One {
            value: mut<Count, value>;
            constructor(value: mut<Count>) { this.value = value; }
        }
        type Either = One | Pair;
        function read(value: Either): int32 {
            if (is<One>(value)) return value.value.n;
            return value.left.n + value.right.n;
        }
        export function main(): void {
            let a = new Count(1); let b = new Count(3);
            { const one: Either = new One(a); if (read(one) !== 1) throw new Error("one"); }
            { const pair: Either = new Pair(a,b); if (read(pair) !== 4) throw new Error("pair"); }
        }
    `;
    const { files, code } = fileOf(source);
    assert.equal(changeParameters(code, "Either").length, 2);
    assert.match(code, /Either\[_, EmptyChange\]/);
    assert.match(code, /Either\[_, _\]/);
    assert.doesNotMatch(code, /MutUnsafeAnyOrigin|unsafe_mut_cast/);
    assert.equal(runOutput(files, "unequal-mutable-origins"), "");
});

test("the active loan in a shorter union arm lasts as long as the stored field", () => {
    const source =
        counters +
        `
        class One {
            value: mut<Count, value>;
            constructor(value: mut<Count>) { this.value = value; }
        }
        type Either = One | Pair;
        class Holder {
            item: origins<Either, item>;
            constructor(item: owned<Either>) { this.item = move(item); }
        }
        export function main(): void {
            let a = new Count(1);
            const stored = new Holder(new One(a));
            a.n += 1;
            if (is<One>(stored.item) && stored.item.value.n !== 1) throw new Error("loan");
        }`;
    const valid = source.replace("a.n += 1;", "");
    const { files } = fileOf(valid);
    assert.equal(runOutput(files, "retained-short-arm"), "");
    assert.throws(() => fileOf(source), /The case is refused: .*LOAN02/);
});

test("a read interface shares positions across one and two mutable subjects", () => {
    const source =
        counters +
        `
        interface Evidence { total(): int32; }
        class One implements Evidence {
            value: mut<Count, value>;
            constructor(value: mut<Count>) { this.value = value; }
            total(): int32 { return this.value.n; }
        }
        class Two implements Evidence {
            left: mut<Count, left>;
            right: mut<Count, right>;
            constructor(left: mut<Count>, right: mut<Count>) { this.left = left; this.right = right; }
            total(): int32 { return this.left.n + this.right.n; }
        }
        function sum(one: Evidence, two: Evidence): int32 { return one.total() + two.total(); }
        export function main(): void {
            let a = new Count(1); let b = new Count(2); let c = new Count(3);
            const one = new One(a);
            const two = new Two(b, c);
            if (sum(one, two) !== 6 || sum(two, one) !== 6) throw new Error("evidence");
        }`;
    const { files, code } = fileOf(source);
    assert.equal(changeParameters(code, "Evidence").length, 2);
    assert.doesNotMatch(code, /MutUnsafeAnyOrigin|unsafe_mut_cast/);
    assert.equal(runOutput(files, "read-interface-origins"), "");
});

const recursiveChain =
    counters +
    `
        class Chain {
            left: mut<Count, left>;
            right: mut<Count, right>;
            next: origins<Chain[], next>;
            constructor(left: mut<Count>, right: mut<Count>, next: owned<Chain[]>) {
                this.left = left; this.right = right; this.next = move(next);
            }
            apply(this: mut<Chain>): void { advance(this.left, this.right); }
        }
`;

test("recursive storage reuses the finite origins of the component", () => {
    const source =
        recursiveChain +
        `
        export function main(): void {
            let a = new Count(1); let b = new Count(2);
            { let node = new Chain(a,b,[]); node.apply(); }
            if (a.n !== 2 || b.n !== 4) throw new Error("chain");
        }
    `;
    const { files, code } = fileOf(source);
    assert.deepEqual(changeParameters(code, "Chain"), ["left_origin", "right_origin"]);
    assert.match(code, /out self: Chain\[origin_of\([^)]+, [^)]+\), origin_of\([^)]+, [^)]+\)\]/);
    assert.doesNotMatch(code, /unsafe_mut_cast/);
    assert.equal(runOutput(files, "recursive-mutable-origins", undefined, [], memoryCheck()), "");
});

test("a recursive class argument projects its header once through a writable and shared input", () => {
    const source =
        recursiveChain +
        `
        class Handle<T> {
            current: mut<T, current>;
            constructor(current: mut<T>) { this.current = current; }
        }
        function bump(h: mut<Handle<Chain>>): void {
            h.current.left.n += 1;
            h.current.right.n += 2;
        }
        function readPair(h: Handle<Chain>): int32 { return h.current.left.n + h.current.right.n; }
        export function main(): void {
            let a = new Count(1);
            let b = new Count(2);
            let node = new Chain(a, b, []);
            let handle = new Handle<Chain>(node);
            bump(handle);
            if (readPair(handle) !== 6) throw new Error("recursive");
        }`;
    const { files, code } = fileOf(source);
    assert.deepEqual(changeParameters(code, "Chain"), ["left_origin", "right_origin"]);
    const write = code.match(
        /def bump\[(\w+): MutOrigin, (\w+): MutOrigin, (\w+): MutOrigin\]\(mut h: Handle\[Chain\[\1, \2\], Pointer\[Chain\[\1, \2\], \3\], \3\]/,
    );
    assert.ok(write);
    assert.equal(new Set(write.slice(1)).size, 3);
    assert.match(code, /def read_pair\(h: Handle\[Chain\[_, _\], Pointer\[Chain\[_, _\], _\], _\]/);
    assert.match(code, /origin_of\(handle\.T\.left_origin\)/);
    assert.match(code, /origin_of\(handle\.T\.right_origin\)/);
    assert.doesNotMatch(code, /MutUnsafeAnyOrigin|\brun(?:steps|looped)\b|\.step ==/);
    assert.equal(runOutput(files, "recursive-argument"), "");
});

test("a generic routine returning a scalar has no constructor parameters to look up", () => {
    const source =
        counters +
        `
        function answer<T>(value: T): int32 { return 42; }
        export function main(): void {
            let a = new Count(1); let b = new Count(2);
            let pair = new Pair(a,b);
            if (answer<Pair>(pair) !== 42) throw new Error("argument");
        }`;
    const { files, code } = fileOf(source);
    assert.match(code, /answer\[type_of\(pair\)\]\(lendany\(pair\)\)/);
    assert.equal(runOutput(files, "ordinary-record-input"), "");
});

test("typed steps share a traversal across distinct owners, nested lists and empty lists", () => {
    const source = `
        import { drop } from "lang:classes";
        import { record, notes } from "./boundary";
        class Count {
            n: int32;
            constructor(n: int32) { this.n = n; }
        }
        class Chain {
            left: mut<Count, left>;
            right: mut<Count, right>;
            next: origins<Chain[], next>;
            constructor(left: mut<Count>, right: mut<Count>, next: owned<Chain[]>) {
                this.left = left; this.right = right; this.next = move(next);
            }
            @drop end(this: mut<Chain>): void {
                record(this.left.n * 10 + this.right.n);
                this.left.n += 1;
            }
        }
        class Parent {
            first: origins<Chain, first>;
            second: origins<Chain, second>;
            constructor(first: owned<Chain>, second: owned<Chain>) {
                this.first = move(first); this.second = move(second);
            }
        }
        function visit(): void {
            let a = new Count(1); let b = new Count(2);
            let c = new Count(3); let d = new Count(4);
            let x = new Count(5); let y = new Count(6);
            const parent = new Parent(new Chain(a,b,[]),new Chain(c,d,[new Chain(x,y,[])]));
            if (parent.first.left.n !== 1) throw new Error("parent");
        }
        export function main(): void {
            visit();
            const log = notes();
            if (log.len() !== 3 || log[0] !== 34 || log[1] !== 56 || log[2] !== 12)
                throw new Error("origins or order");
        }`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.doesNotMatch(code, /MutUnsafeAnyOrigin|\brun(?:steps|looped)\b|\.step ==|\.into\([^\n]+, \d+\)/);
    assert.match(code, /placeat\[Chain\[\w+, \w+\]\]/);
    assert.match(code, /def step_\d+\[Executor: AnyType, \w+: MutOrigin, \w+: MutOrigin\]/);
    assert.match(code, /def step_\d+\[Executor: AnyType, \w+: Origin, \w+: Origin\]/);
    assert.doesNotMatch(code, /unsafe_mut_cast/);
    const witnesses = code.match(/var \w+ = HookOrigin\[\w+\]\(\)/g) ?? [];
    assert.equal(witnesses.length, 2);
    assert.match(code, /elementtype\(/);
    assert.match(code, /bind_step_\d+/);
    assert.equal(runOutput(files, "typed-steps", undefined, [], memoryCheck()), "");
    // A read-only substitution must fail at the proof, even if the payload type would otherwise compile.
    const invalid = files.map(file => ({
        ...file,
        text: file.text.replace(/HookOrigin\[(\w+)\]\(\)/, "HookOrigin[ImmOrigin($1)]()"),
    }));
    assert.throws(
        () => runOutput(invalid, "read-only-hook"),
        /constraint failed: the drop hook receiver requires a writable origin/,
    );
});

test("a borrowed callback in a constructor has a live owner on both exits", () => {
    const source = `
        class Numbers {
            n: uint32;
            constructor(n: uint32) { this.n = n; }
        }
        type Compare = (a: uint32, b: uint32) => int32;
        class Order {
            result: int32;
            constructor(n: uint32, compare: Compare) {
                this.result = compare(1, 2);
                if (n === 0) throw new Error("zero");
            }
        }
        function order(numbers: Numbers): Order {
            return new Order(numbers.n, (a, b) => numbers.n === a ? -1 : 1);
        }
        export function main(): void {
            const answer = order(new Numbers(1));
            if (answer.result !== -1) throw new Error("order");
            let failed = false;
            try { order(new Numbers(0)); } catch { failed = true; }
            if (!failed) throw new Error("missing failure");
        }`;
    const { files } = fileOf(source);
    assert.equal(runOutput(files, "borrowed-constructor-callback"), "");
});

test("one application keeps the record and function parameters", () => {
    const source = `
        type Envelope<T> = { payload: T, stamp: uint32 };
        function wrap<T>(value: owned<T>): origins<Envelope<T>, value> {
            return { payload: move(value), stamp: 5 };
        }
        export function main(): void {
            const entry = wrap<string>("letter");
            if (entry.payload !== "letter" || entry.stamp !== 5) throw new Error("record");
        }`;
    const { files, code } = fileOf(source);
    assert.equal(code.match(/^struct Envelope\w*\[/gm)?.length, 1);
    assert.match(code, /var payload: Self\.T\b/);
    assert.match(code, /def wrap\[T: [^\n]+\].*-> Envelope\w*\[T\]/);
    assert.equal(runOutput(files, "one-envelope"), "");
});

test("ReadOf crosses an input, a result and a field for a number, a text and an object", () => {
    const source = `
        class Point { readonly x: int32; constructor(x: int32) { this.x = x; } }
        type View<T> = { item: borrow<T> };
        function observe<T>(value: T): borrow<T, value> { return value; }
        function view<T>(value: T): origins<View<T>, value> { return { item: value }; }
        export function main(): void {
            const value: int32 = 7;
            const tag: string = "key";
            const point = new Point(11);
            const a = view<int32>(value);
            const b = view<string>(tag);
            const c = view<Point>(point);
            if (observe<int32>(a.item) !== 7 || observe<string>(b.item) !== "key" || observe<Point>(c.item).x !== 11)
                throw new Error("view");
        }`;
    const { files, code } = fileOf(source);
    assert.equal(code.match(/^struct View\w*\[/gm)?.length, 1);
    assert.equal(code.match(/^def observe\w*\[/gm)?.length, 1);
    assert.match(code, /var item: ReadOf\[Self\.T, Self\.origin_r\]/);
    assert.match(code, /def observe\[T: .*\]\(value: ReadOf\[T, (\w+)\]\) -> ReadOf\[T, \1\]/);
    assert.equal(runOutput(files, "record-reads"), "");
});

test("a method parameter supplied by its receiver aliases the class parameter", () => {
    const source = `
        import { NonNull } from "lang:capabilities";
        class Shelf<T> {
            item: origins<T, item>;
            constructor(item: owned<T>) { this.item = move(item); }
            peek<U extends NonNull>(this: Shelf<U>): borrow<U, this> { return this.item; }
        }
        export function main(): void {
            const a = new Shelf<int32>(17);
            const b = new Shelf<string>("b");
            if (a.peek() !== 17 || b.peek() !== "b") throw new Error("alias");
        }`;
    const { files, code } = fileOf(source);
    assert.equal(code.match(/^struct Shelf\w*\[/gm)?.length, 1);
    assert.equal(code.match(/def peek\b/g)?.length, 1);
    assert.match(code, /def peek\(self\) -> ReadOf\[Self\.T, origin_of\(self\)\]/);
    assert.equal(runOutput(files, "method-alias"), "");
});

test("an owned method input requires a deinit condition on only its applications", () => {
    const source = `
        import { drop } from "lang:classes";
        import { record, notes } from "./boundary";
        class Ticket {
            @drop close(this: mut<Ticket>): void { record(5); }
        }
        class Bin<T> {
            item: origins<T, item>;
            constructor(item: owned<T>) { this.item = move(item); }
            replace(this: mut<Bin<T>>, item: owned<T>): void { this.item = move(item); }
        }
        function exercise(): void {
            let a = new Bin<string>("old");
            const b = new Bin<Ticket>(new Ticket());
            a.replace("new");
            if (a.item !== "new") throw new Error("replace");
        }
        export function main(): void {
            exercise();
            const log = notes();
            if (log.len() !== 1 || log[0] !== 5) throw new Error("release");
        }`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.equal(code.match(/^struct Bin\w*\[/gm)?.length, 1);
    assert.match(code, /def replace\(mut self, [^\n]*where conforms_to\(Self\.T, Deinitable\)/);
    assert.equal(runOutput(files, "method-condition"), "");
});

test("a choice function selects the matching overload at compile time in one method", () => {
    const source = `
        import { base } from "lang:comptime";
        type Key = base<string | boolean>;
        function weight(n: string): int32 { return n === "abc" ? 3 : 2; }
        function weight(n: boolean): int32 { return n ? 7 : 8; }
        function score<K extends Key>(key: K): int32 { return weight(base(key)); }
        class Rated<K extends Key> {
            key: K;
            constructor(key: owned<K>) { this.key = move(key); }
            value(): int32 { return score<K>(this.key); }
        }
        export function main(): void {
            const a = new Rated<boolean>(true);
            const b = new Rated<string>("abc");
            if (a.value() + b.value() !== 10) throw new Error("score");
        }`;
    const { files, code } = fileOf(source);
    assert.equal(code.match(/^struct Rated\w*\[/gm)?.length, 1);
    assert.equal(code.match(/def value\(self\)/g)?.length, 1);
    assert.match(code, /comptime if \w+ == (Bool|String):/);
    assert.match(code, /rebind\[StringSpan\[/);
    assert.match(code, /rebind\[Bool\]/);
    assert.equal(runOutput(files, "method-choice"), "");
});

test("an open clone keeps its receiver arguments and a bare parameter uses the selected copy", () => {
    const source = `
        import { operators } from "lang:arithmetic";
        import { Clone } from "lang:capabilities";
        class Owner { constructor() {} }
        class Rc<T> implements Clone {
            readonly n: int32;
            constructor(n: int32) { this.n = n; }
            [operators.clone](this: Rc<T>): Rc<T> { return new Rc<T>(this.n + 1); }
        }
        function current<T>(value: Rc<T>): Rc<T> { return value.clone(); }
        function duplicate<T extends Clone>(value: T): T { return value.clone(); }
        export function main(): void {
            const a = new Rc<Owner>(2);
            const b = new Rc<string>(7);
            if (current<Owner>(a).n !== 3 || current<string>(b).n !== 8) throw new Error("receiver");
            if (duplicate<Rc<Owner>>(a).n !== 3 || duplicate<string>("text") !== "text") throw new Error("plain");
        }`;
    const { files, code } = fileOf(source);
    assert.match(code, /def current\[T: [^\n]+\].*-> Rc\[T\]/);
    assert.equal(runOutput(files, "open-clone"), "");
});

test("clearing a list field requires the element end on the method", () => {
    const source = `
        class Batch<T> {
            items: T[];
            constructor() { this.items = []; }
            clear(this: mut<Batch<T>>): void { this.items.clear(); }
        }
        export function main(): void {
            let batch = new Batch<string>();
            batch.items.push("one");
            batch.clear();
            if (batch.items.len() !== 0) throw new Error("clear");
        }`;
    const { files } = fileOf(source);
    assert.equal(runOutput(files, "clear-through-field"), "");
});

test("a closure with no failure exit calls the nonthrowing application of a generic function", () => {
    const source = `
        import { record, notes } from "./boundary";
        interface Job { close(): void; }
        class Loud implements Job { close(): void { throw new Error("loud"); } }
        class Quiet implements Job { close(): void { record(6); } }
        function retire<T extends Job>(item: owned<T>): void { item.close(); }
        function invoke(callback: () => void): void { callback(); }
        export function main(): void {
            invoke(() => retire<Quiet>(new Quiet()));
            try { retire<Loud>(new Loud()); }
            catch (error) {
                const log = notes();
                if (log.len() === 1 && log[0] === 6) return;
            }
            throw new Error("exit");
        }`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    assert.equal(runOutput(files, "closure-without-failure-exit"), "");
});

test("a read of a wider arm keeps a fresh field once and an existing field in place", () => {
    const source = `
        import { record, notes } from "./boundary";
        class Row { n: int32; constructor(n: int32) { this.n = n; } }
        class Box { readonly row: Row; constructor(n: int32) { this.row = new Row(n); } }
        function make(n: int32): Box { record(n); return new Box(n); }
        function number(item: Row | null): int32 { return item === null ? 0 : item.n; }
        export function main(): void {
            const box = new Box(7);
            const sum = number(make(2).row) + number(box.row) + number(make(3).row);
            const log = notes();
            if (sum !== 12 || log.len() !== 2 || log[0] !== 2 || log[1] !== 3) throw new Error("arm");
        }`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    assert.equal(runOutput(files, "wider-fresh-member"), "");
});

test("two return paths keep the entire input, one path keeps just its named mutable field", () => {
    const source = `
        class Cell { n: int32; constructor(n: int32) { this.n = n; } }
        class Pair {
            left: mut<Cell, left>;
            right: mut<Cell, right>;
            constructor(left: mut<Cell>, right: mut<Cell>) { this.left = left; this.right = right; }
        }
        function either(pair: Pair, first: boolean): borrow<Cell, pair> {
            if (first) return pair.left;
            return pair.right;
        }
        function last(pair: Pair): borrow<Cell, pair> { return pair.right; }
        export function main(): void {
            let left = new Cell(2);
            let right = new Cell(3);
            const pair = new Pair(left, right);
            if (either(pair, true).n !== 2 || either(pair, false).n !== 3 || last(pair).n !== 3)
                throw new Error("field");
        }`;
    const { files, code } = fileOf(source);
    assert.match(code, /def either\(.*origin_of\(pair\)/);
    assert.match(code, /def last\(.*pair\.right_origin/);
    assert.equal(runOutput(files, "field-or-whole"), "");
});

test("a nested constructor follows actual inputs and joins both when reachable stores disagree", () => {
    const source = `
        class Cell { n: int32; constructor(n: int32) { this.n = n; } }
        class Pair {
            left: mut<Cell, left>;
            right: mut<Cell, right>;
            constructor(left: mut<Cell>, right: mut<Cell>) { this.left = left; this.right = right; }
        }
        class Reversed {
            readonly pair: origins<Pair, a | b>;
            constructor(a: mut<Cell>, b: mut<Cell>) { this.pair = new Pair(b, a); }
        }
        class Either {
            readonly pair: origins<Pair, a | b>;
            constructor(a: mut<Cell>, b: mut<Cell>, flip: boolean) {
                if (flip) { this.pair = new Pair(b, a); }
                else { this.pair = new Pair(a, b); }
            }
        }
        function digits(pair: Pair): int32 { return pair.left.n * 10 + pair.right.n; }
        function check(flip: boolean): int32 {
            let left = new Cell(3);
            let right = new Cell(4);
            const sum = new Either(left, right, flip);
            return digits(sum.pair);
        }
        export function main(): void {
            let a = new Cell(1);
            let b = new Cell(2);
            const reversed = new Reversed(a,b);
            if (digits(reversed.pair) !== 21 || check(true) !== 43 || check(false) !== 34)
                throw new Error("stored");
        }`;
    const { files, code } = fileOf(source);
    assert.match(code, /out self: Reversed\[(\w+), (\w+)\], ref\[\2\] a: Cell, ref\[\1\] b: Cell/);
    assert.match(code, /origin_of\(origin_change_0, origin_change_\d+\)/);
    assert.equal(runOutput(files, "nested-origins"), "");
});

test("timeout releases each guard within its own source block on success and failure", () => {
    const source = `
        import { drop } from "lang:classes";
        import { record, notes } from "./boundary";
        class Guard {
            readonly id: int32;
            constructor(id: int32) { this.id = id; }
            read(stage: int32): int32 {
                if (this.id === stage) throw new Error("timeout");
                return this.id;
            }
            @drop end(this: mut<Guard>): void { record(this.id); }
        }
        function timeout(stage: int32): int32 {
            let revision: int32 = 0;
            {
                const guard = new Guard(1);
                revision = guard.read(stage);
            }
            { const step = revision + 1; record(step); }
            {
                const guard = new Guard(3);
                if (stage === 4) return 0;
                return guard.read(stage);
            }
        }
        function run(stage: int32): int32 {
            try { return timeout(stage); } catch { return -1; }
        }
        export function main(): void {
            if (run(0) !== 3 || run(1) !== -1 || run(3) !== -1 || run(4) !== 0) throw new Error("answer");
            const log = notes();
            if (log.len() !== 10 || log[0] !== 1 || log[1] !== 2 || log[2] !== 3 || log[3] !== 1 ||
                log[4] !== 1 || log[5] !== 2 || log[6] !== 3 || log[7] !== 1 || log[8] !== 2 || log[9] !== 3)
                throw new Error("ends");
        }`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.equal(code.match(/^    comptime if True:/gm)?.length, 2);
    assert.equal(runOutput(files, "two-guards"), "");
});

test("a nested read shares one view with a loan of the same field and cannot write", () => {
    const source =
        counters +
        `
        class Positions {
            headers: mut<Pair, headers>;
            reports: mut<Count, reports>;
            constructor(headers: mut<Pair>, reports: mut<Count>) {
                this.headers = headers;
                this.reports = reports;
            }
        }
        function more(at: mut<Positions>): void { at.headers.right.n += 2; }
        function rules(headers: Pair): borrow<Count, headers> { return headers.right; }
        function warn(at: Positions, found: Count): int32 { return at.reports.n + found.n; }
        function external(at: Positions): int32 {
            const found: borrow<Count> = rules(at.headers);
            return warn(at, found) + warn(at, found);
        }
        export function main(): void {
            let left = new Count(1);
            let right = new Count(1);
            let reports = new Count(1);
            let headers = new Pair(left, right);
            let at = new Positions(headers, reports);
            more(at);
            if (external(at) !== 8) throw new Error("read");
        }`;
    const { files, code } = fileOf(source);
    assert.match(code, /def more\[.*MutOrigin.*\]\(mut at: Positions\[/);
    assert.equal(code.match(/ref at_read = rebind\[Positions\[/g)?.length, 1);
    assert.equal(code.match(/warn\(at_read, found\)/g)?.length, 2);
    assert.doesNotMatch(code, /UnsafeAnyOrigin|unsafe_mut_cast/);
    assert.equal(runOutput(files, "shared-positions"), "");
    const broken = files.map(file => ({
        ...file,
        text: file.text.replace(
            /^(    ref at_read = rebind\[Positions\[.*)$/m,
            "$1\n    at_read.headers[].right[].n += 2",
        ),
    }));
    assert.throws(() => runOutput(broken, "write-shared-positions"), /must be mutable|immutable (value|reference)/);
});

test("a generic record keeps its element argument when read through a shared view", () => {
    const source =
        counters +
        `
        class Slot<T> {
            readonly value: origins<T, value>;
            here: mut<Count, here>;
            constructor(value: owned<T>, here: mut<Count>) {
                this.value = move(value);
                this.here = here;
            }
        }
        function total<T>(slot: Slot<T>, found: Count): int32 { return slot.here.n + found.n; }
        function check<T>(slot: Slot<T>): int32 { return total<T>(slot, slot.here); }
        export function main(): void {
            let a = new Count(3);
            let b = new Count(4);
            const first = new Slot<string>("hello", a);
            const second = new Slot<int32>(5, b);
            if (check<string>(first) !== 6 || check<int32>(second) !== 8) throw new Error("slot");
        }`;
    const { files, code } = fileOf(source);
    assert.equal(code.match(/^struct Slot\[/gm)?.length, 1);
    assert.match(code, /ref slot_read = rebind\[Slot\[\w+, ImmOrigin\(origin_of\(slot\.here_origin\)\)/);
    assert.equal(runOutput(files, "shared-slot"), "");
});

test("a constructor which changes a retained argument refuses a shared loan", () => {
    const source =
        counters +
        `
        function bump(value: mut<Count>): void { value.n += 1; }
        class Outer {
            first: mut<Count, first>;
            other: mut<Count, other>;
            constructor(first: mut<Count>, other: mut<Count>) {
                bump(first);
                this.first = first;
                this.other = other;
            }
        }
        export function main(): void {
            let a = new Count(2);
            let b = new Count(3);
            const outer = new Outer(a, b);
            if (outer.first.n !== 3 || outer.other.n !== 3) throw new Error("outer");
        }`;
    const { files, code } = fileOf(source);
    assert.match(
        code,
        /def __init__\[(\w+): MutOrigin\]\(out self: Outer\[\1, Self.other_origin\], ref\[\1\] first: Count, ref\[Self.other_origin\] other: Count\)/,
    );
    assert.equal(runOutput(files, "constructor-write"), "");
    const shared = files.map(file => ({
        ...file,
        text: file.text
            .replace("Outer(a, b)", "Outer(lend(a)[], b)")
            .replace(/^def main_entry/m, "from tsonic_runtime.place import lend\n\ndef main_entry"),
    }));
    assert.throws(
        () => runOutput(shared, "constructor-write-refused"),
        /mutable|no matching function in initialization/,
    );
});

test("a borrowed class parameter uses its field origin with and without loans inside the argument", () => {
    const source =
        counters +
        `
        interface Question { closed(): boolean; }
        class Unasked implements Question {
            n: int32;
            constructor() { this.n = 10; }
            closed(): boolean { return false; }
        }
        class Query implements Question {
            hit: mut<Count, hit>;
            constructor(hit: mut<Count>) { this.hit = hit; }
            closed(): boolean { return this.hit.n === 0; }
        }
        class Walk<Q extends Question> {
            question: mut<Q, question>;
            reports: mut<Count, reports>;
            readonly closed: boolean;
            constructor(question: mut<Q>, reports: mut<Count>) {
                this.closed = question.closed();
                this.question = question;
                this.reports = reports;
            }
        }
        function touch(w: mut<Walk<Query>>): void {
            w.question.hit.n += 1;
            w.reports.n += 3;
        }
        function sum(w: Walk<Query>): int32 { return w.question.hit.n + w.reports.n; }
        function change(w: mut<Walk<Unasked>>): void {
            w.question.n += 1;
            w.reports.n += 2;
        }
        function check(w: Walk<Unasked>): int32 { return w.question.n + w.reports.n; }
        export function main(): void {
            let hit = new Count(0);
            let question = new Query(hit);
            let reports = new Count(7);
            let walk = new Walk<Query>(question, reports);
            if (!walk.closed || walk.question.hit.n !== 0 || walk.reports.n !== 7) throw new Error("walk");
            touch(walk);
            if (sum(walk) !== 11) throw new Error("nested");
            let plain = new Unasked();
            let other = new Count(8);
            let second = new Walk<Unasked>(plain, other);
            change(second);
            if (second.closed || check(second) !== 21) throw new Error("second");
        }`;
    const { files, code } = fileOf(source);
    assert.match(
        code,
        /struct Walk\[Q: [^,]+, QuestionStorage: [^,]+, question_origin: Origin, reports_origin: Origin\]/,
    );
    assert.match(
        code,
        /def __init__\[(\w+): Origin\]\(out self: Walk\[Query\[\1\], Pointer\[Query\[\1\], Self.question_origin\], Self.question_origin, Self.reports_origin\], ref\[Self.question_origin\] question: Query\[\1\]/,
    );
    assert.match(
        code,
        /def __init__\(out self: Walk\[Unasked, Pointer\[Unasked, Self\.question_origin\], Self\.question_origin, Self\.reports_origin\]/,
    );
    assert.match(
        code,
        /def change\[(\w+): MutOrigin, \w+: MutOrigin\]\(mut w: Walk\[Unasked, Pointer\[Unasked, \1\], \1, /,
    );
    assert.match(code, /def check\(w: Walk\[Unasked, Pointer\[Unasked, _\], _, _\]/);
    assert.match(
        code,
        /def touch\[(\w+): MutOrigin, (\w+): MutOrigin, (\w+): MutOrigin\]\(mut w: Walk\[Query\[\1\], Pointer\[Query\[\1\], \2\], \2, \3\]/,
    );
    assert.match(code, /Query\[ImmOrigin\(origin_of\(walk\.Q\.hit_origin\)\)\]/);
    assert.doesNotMatch(code, /MutUnsafeAnyOrigin/);
    assert.equal(runOutput(files, "walk-question"), "");
});

test("a protected constructor result and a returned record keep the receiver's origins", () => {
    const source =
        counters +
        `
        class View {
            slot: mut<Count, slot>;
            constructor(slot: mut<Count>) { this.slot = slot; }
        }
        class Table {
            slot: Count;
            constructor() { this.slot = new Count(4); }
            view(this: mut<Table>, fail: boolean): origins<View, this> {
                if (fail) throw new Error("empty");
                return new View(this.slot);
            }
        }
        function change(table: mut<Table>, fail: boolean): int32 {
            try {
                let cell = table.view(fail);
                cell.slot.n += 1;
                return cell.slot.n;
            } catch (error) {
                if (error.message !== "empty") throw new Error("wrong failure");
                return -1;
            }
        }
        export function main(): void {
            let table = new Table();
            if (change(table, true) !== -1) throw new Error("failure");
            if (change(table, false) !== 5) throw new Error("success");
            if (table.slot.n !== 5) throw new Error("duplicate");
        }`;
    const { code, files } = fileOf(source);
    assert.match(code, /def view\(mut self, [^\n]+ -> View\[origin_of\(self\)\]/);
    assert.doesNotMatch(code, /MutUnsafeAnyOrigin|rebind_var\[View/);
    assert.equal(runOutput(files, "returned-origins", undefined, [], memoryCheck()), "");
});

test("an empty result joins each carried position of the two supplied records separately", () => {
    const source =
        counters +
        `
        function change(first: owned<Pair>, second: owned<Pair>, yes: boolean): void {
            let selected = yes ? move(first) : move(second);
            let next = move(selected);
            next.apply();
        }
        function inspect(first: owned<Pair>, second: owned<Pair>, yes: boolean): int32 {
            let selected = yes ? move(first) : move(second);
            let next = move(selected);
            return next.left.n + next.right.n;
        }
        function run(yes: boolean): void {
            let a = new Count(0); let b = new Count(1);
            let c = new Count(2); let d = new Count(3);
            if (inspect(new Pair(a,b), new Pair(c,d), yes) !== (yes ? 1 : 5)) throw new Error("read");
            change(new Pair(a,b), new Pair(c,d), yes);
            if (a.n !== (yes ? 1 : 0) || b.n !== (yes ? 3 : 1) ||
                c.n !== (yes ? 2 : 3) || d.n !== (yes ? 3 : 5)) throw new Error("choice");
        }
        export function main(): void { run(true); run(false); }`;
    const { code, files } = fileOf(source);
    assert.match(code, /origin_of\(type_of\(first\)\.left_origin, type_of\(second\)\.left_origin\)/);
    assert.match(code, /origin_of\(type_of\(first\)\.right_origin, type_of\(second\)\.right_origin\)/);
    assert.doesNotMatch(code, /MutUnsafeAnyOrigin/);
    const reader = code.match(/def inspect[^\n]*/);
    assert.ok(reader);
    assert.doesNotMatch(reader[0], /MutOrigin/);
    assert.equal(runOutput(files, "joined-record", undefined, [], memoryCheck()), "");
});

test("a write after a return and another owned argument reaches the original holder", () => {
    const source =
        counters +
        `
        function relay(pair: owned<Pair>): Pair { return move(pair); }
        function applyPair(pair: owned<Pair>): void { pair.apply(); }
        function send(pair: owned<Pair>): void { applyPair(relay(move(pair))); }
        export function main(): void {
            let a = new Count(0); let b = new Count(1);
            send(new Pair(a,b));
            if (a.n !== 1 || b.n !== 3) throw new Error("transfer");
        }`;
    const { code, files } = fileOf(source);
    assert.doesNotMatch(code, /MutUnsafeAnyOrigin/);
    assert.equal(runOutput(files, "returned-holder", undefined, [], memoryCheck()), "");
});

test("a phantom class argument has no supplying value and stores no live loan", () => {
    const source =
        counters +
        `
        class Marker<T> {
            n: int32;
            constructor(n: int32) { this.n = n; }
            see(value: T): int32 { return this.n; }
        }
        export function main(): void {
            let a = new Count(1); let b = new Count(2);
            const marker = new Marker<Pair>(9);
            {
                let pair = new Pair(a,b);
                pair.apply();
                if (marker.see(pair) !== 9) throw new Error("marker");
            }
            a.n += 1;
            if (a.n !== 3 || b.n !== 4 || marker.n !== 9) throw new Error("loan");
        }`;
    const { files, code } = fileOf(source);
    assert.match(code, /Marker\[Pair\[EmptyChange, EmptyChange\]\]/);
    assert.doesNotMatch(code, /MutUnsafeAnyOrigin|Pair\[EmptyChange, EmptyChange\]\(a, b\)/);
    assert.equal(runOutput(files, "phantom-slot", undefined, [], memoryCheck()), "");
});

test("each writable span binds its own origin and a subslice keeps the caller's storage", () => {
    const source = `
        function edit(first: mut<Slice<int32>>, second: mut<Slice<int32>>): void {
            let tail: mut<Slice<int32>> = first.slice(1);
            tail[0] += 2;
            second[0] += 3;
        }
        export function main(): void {
            let a: int32[] = [1, 4];
            let b: int32[] = [2, 5];
            edit(a, b);
            if (a[0] !== 1 || a[1] !== 6 || b[0] !== 5 || b[1] !== 5) throw new Error("spans");
        }`;
    const { files, code } = fileOf(source);
    const parameters =
        /def edit\[(\w+): MutOrigin, (\w+): MutOrigin\]\(first: Span\[Int32, \1\], second: Span\[Int32, \2\]\)/.exec(
            code,
        );
    assert.ok(parameters, code);
    assert.notEqual(parameters[1], parameters[2]);
    assert.doesNotMatch(code, /MutUnsafeAnyOrigin/);
    assert.equal(runOutput(files, "independent-spans", undefined, [], memoryCheck()), "");
});

const guardedOwner = readFileSync(new URL("loans/moves/owner-beside-a-kept-object.ts", import.meta.url), "utf8");

test("a guarded local initialized once takes its change origin from its initial value", () => {
    const { code, files } = fileOf(guardedOwner);
    assert.match(code, /var bodies = Keep\(Bodies\(log\)\)/);
    assert.doesNotMatch(code, /bodies\.fill\(|Bodies\[MutUnsafeAnyOrigin\]/);
    assert.match(code, /bodies\.take\(\)\.release\(\)/);
    assert.equal(runOutput(files, "guarded-initial", undefined, [], memoryCheck()), "");
});

test("a guarded local that is replaced retains its separately declared storage", () => {
    const source = guardedOwner.replace(
        "let bodies = new Bodies(log);",
        "let other = new Log(); let bodies = new Bodies(other); bodies = new Bodies(log);",
    );
    const { code, files } = fileOf(source);
    assert.match(code, /var bodies: Keep\[/);
    assert.match(code, /bodies\.fill\(Bodies\(other\)\)/);
    assert.doesNotMatch(code, /var bodies = Keep\(/);
    assert.equal(runOutput(files, "guarded-replacement", undefined, [], memoryCheck()), "");
});

test("a guarded local installed only after a failing operation starts vacant", () => {
    const source =
        guardedOwner
            .slice(0, guardedOwner.indexOf("export function main"))
            .replace(
                "let bodies = new Bodies(log);",
                "let bodies: Bodies; prepare(inspecting); bodies = new Bodies(log);",
            ) +
        `
        function prepare(fail: boolean): void { if (fail) throw new Error("before fill"); }
        export function main(): void {
            if (compile(false) !== 2) throw new Error("success");
            try {
                compile(true);
            } catch (error) {
                if (error.message !== "before fill") throw new Error("failure");
                return;
            }
            throw new Error("missing failure");
        }`;
    const { code, files } = fileOf(source);
    assert.match(code, /var bodies: Keep\[/);
    assert.match(code, /prepare\(inspecting\)[\s\S]*bodies\.fill\(Bodies\(log\)\)/);
    assert.doesNotMatch(code, /var bodies = Keep\(/);
    assert.equal(runOutput(files, "guarded-later-fill", undefined, [], memoryCheck()), "");
});
