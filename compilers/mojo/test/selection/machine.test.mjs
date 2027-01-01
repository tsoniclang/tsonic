// Actions of the language on lists, slices, places and scalars, compiled as ordinary programs and run.
import assert from "node:assert/strict";
import test from "node:test";
import { projectsOf } from "../support/emission.mjs";
import { runOutput } from "../support/output.mjs";

function runApplication(source, label) {
    const { files } = projectsOf({ source }).projects[0];
    assert.equal(runOutput(files, label), "");
}

test("scalar conversions keep their values and refuse the invalid ones", () => {
    runApplication(
        `
        function point(n: uint32): uint32 { return char(n).code; }
        function ascii(c: char): uint8 { return c.code8; }
        function unit(c: char): uint16 { return c.code16; }
        function fail(message: string): void { throw new Error(message); }
        export function main(): void {
            if (point(1114111) !== 1114111 || point(57344) !== 57344 || point(55295) !== 55295) throw new Error("point");
            if (ascii(char(127)) !== 127 || unit(char(65535)) !== 65535) throw new Error("narrow");
            let count: int32 = 0;
            try { point(55296); } catch (e) { count += 1; }
            try { point(57343); } catch (e) { count += 1; }
            try { point(1114112); } catch (e) { count += 1; }
            try { ascii(char(128)); } catch (e) { count += 1; }
            try { unit(char(65536)); } catch (e) { count += 1; }
            try { fail("kept"); } catch (e) { if (e.message === "kept") count += 1; }
            if (count !== 6) throw new Error("wrong catch");
        }`,
        "scalar-actions",
    );
});

test("list calls keep both spread modes and leave the list intact on a failed swap", () => {
    runApplication(
        `
        function initial(): int32[] {
            let first: int32[] = [1, 2];
            return [...move(first), 3];
        }
        function longer(xs: int32[]): int32[] { return [...xs, 4]; }
        export function main(): void {
            const source = initial();
            let xs = longer(source);
            xs.reserve(3);
            xs.push(5);
            xs.insert(4, 9);
            xs.swap(0, 5);
            let failed = false;
            try { xs.swap(1, xs.len()); } catch (e) { failed = true; }
            if (!failed || source.len() !== 3 || xs.len() !== 6 || xs[0] !== 5 || xs[1] !== 2) throw new Error("swap");
            const last = xs.pop();
            if (last === null || last !== 1 || xs.remove(4) !== 9) throw new Error("remove");
            xs.resize(6, 7);
            if (xs[5] !== 7 || xs[3] !== 4) throw new Error("grow");
            xs.resize(2, 8);
            if (xs.len() !== 2 || xs[1] !== 2) throw new Error("shrink");
            xs.clear();
            if (xs.len() !== 0 || xs.pop() !== null) throw new Error("empty");
        }`,
        "list-actions",
    );
});

test("a writable part and both split results change the same storage", () => {
    runApplication(
        `
        function edit(xs: mut<int32[]>): void {
            let view: mut<Slice<int32>> = xs.slice(1);
            view.swap(0, 1);
        }
        function halves(xs: mut<int32[]>): void {
            let [left, right]: mut<Slice<int32>> = xs.split(2);
            left[0] = right[0];
            right[1] = left[1];
        }
        export function main(): void {
            let xs: int32[] = [1, 2, 3, 4];
            edit(xs);
            halves(xs);
            const fixed: int32[3] = [1, 2, 3];
            if (fixed.len() !== 3 || xs.slice(1, 3).len() !== 2) throw new Error("length");
            if (xs[0] !== 2 || xs[1] !== 3 || xs[2] !== 2 || xs[3] !== 3) throw new Error("split");
        }`,
        "slice-actions",
    );
});

test("whole-place replacement returns the old value and installs the new one", () => {
    runApplication(
        `
        export function main(): void {
            let xs: int32[] = [3, 5];
            const old = replace(xs[1], 7);
            if (old !== 5 || xs[0] !== 3 || xs[1] !== 7) throw new Error("element");
            const prior = replace(xs, [9]);
            if (prior.len() !== 2 || prior[1] !== 7 || xs.len() !== 1 || xs[0] !== 9) throw new Error("list");
        }`,
        "replace-value",
    );
});

test("ordinary declarations own their fields even with library names", () => {
    runApplication(
        `
        class Map {
            count: int32;
            constructor(n: int32) { this.count = n; }
        }
        class Set {
            key: Map;
            constructor() { this.key = new Map(7); }
        }
        export function main(): void {
            let set = new Set();
            set.key.count += 2;
            if (set.key.count !== 9) throw new Error("field");
        }`,
        "tables",
    );
});

test("one list layout and host body serve distinct native element types", () => {
    const source = `
        class Rows<T> {
            items: T[];
            constructor() { this.items = []; }
            used(): boolean { return this.items.len() !== 0; }
        }
        function empty<T>(): Rows<T> { return new Rows<T>(); }
        function add<T>(rows: mut<Rows<T>>, item: owned<T>): void {
            rows.items.push(move(item));
        }
        function count<T>(rows: Rows<T>): uint32 { return rows.items.len(); }
        export function main(): void {
            let integers = empty<int32>();
            let flags = empty<boolean>();
            add(integers, 12);
            add(flags, true);
            add(flags, false);
            if (!integers.used() || count(integers) !== 1 || count(flags) !== 2) throw new Error("length");
            if (integers.items[0] !== 12 || !flags.items[0] || flags.items[1]) throw new Error("value");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    for (const header of ["struct Rows", "def empty", "def add", "def count"]) {
        const lines = code.split("\n").filter(line => line.startsWith(header));
        assert.equal(lines.length, 1, lines.join("\n"));
        assert.ok(lines[0].startsWith(header + "["), lines[0]);
    }
    assert.match(code, /empty\[Int32\]\(\)/);
    assert.match(code, /empty\[Bool\]\(\)/);
    assert.match(code, /def used\([^)]*Rows\[Int32\]/);
    assert.doesNotMatch(code, /import .*\blendmut\b/);
    assert.equal(runOutput(files, "generic-rows"), "");
});

test("a stable initializer lends its source but an owned text result keeps its copy", () => {
    const source = `
        class Entry {
            text: string;
            constructor(text: string) { this.text = text; }
        }
        function check(input: Entry): boolean {
            const saved = input.text;
            const next = saved;

            return next === "before";
        }
        function independent(input: Entry): string {
            const saved = input.text;
            return saved;
        }
        export function main(): void {
            let row = new Entry("before");
            if (!check(row)) throw new Error("loan");
            const saved = independent(row);
            row.text = "after";
            if (saved !== "before") throw new Error("copy");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.match(code, /ref saved = input\.text\n    ref next = saved\n\n    return/);
    assert.match(code, /def independent\([^\n]*\n    .*input\.text\.copy\(\)/);
    assert.equal(runOutput(files, "initial-read"), "");
});

test("a receiver can pass two distinct mutable loans together and read a stored optional loan", () => {
    runApplication(
        `
        class Cell {
            n: int32;
            constructor(n: int32) { this.n = n; }
        }
        function bump(first: mut<Cell>, second: mut<Cell>): void {
            first.n += 1;
            second.n += 2;
        }
        class Pair {
            private left: mut<Cell, left>;
            private right: mut<Cell, right>;
            constructor(left: mut<Cell>, right: mut<Cell>) {
                this.left = left;
                this.right = right;
            }
            change(this: mut<Pair>): void { bump(this.left, this.right); }
        }
        class View {
            private readonly cell: borrow<Cell | null, cell>;
            constructor(cell: Cell | null) { this.cell = cell; }
            number(): int32 {
                const selected: borrow<Cell | null> = this.cell;
                return selected === null ? 0 : selected.n;
            }
        }
        export function main(): void {
            let a = new Cell(3);
            let b = new Cell(7);
            {
                let pair = new Pair(a, b);
                pair.change();
            }
            const view = new View(a);
            if (view.number() !== 4 || b.n !== 9) throw new Error("receiver");
        }
        `,
        "separate-receiver-loans",
    );
});

test("borrowed branches deliver the selected owned value and preserve an indexed nested list", () => {
    runApplication(
        `
        class Entry implements Copy {
            readonly n: int32;
            constructor(n: int32) { this.n = n; }
        }
        class Row {
            items: int32[];
            constructor(items: owned<int32[]>) { this.items = move(items); }
        }
        function choose(first: boolean, left: Entry, right: Entry): Entry {
            const result = first ? left : right;
            return result;
        }
        function maybe(first: boolean, left: Entry | null, right: Entry | null): Entry | null {
            const result = first ? left : right;
            return result;
        }
        function read(rows: Row[], row: uint32, index: uint32): int32 {
            return rows[row].items[index];
        }
        export function main(): void {
            const a = new Entry(3);
            const b = new Entry(7);
            const rows: Row[] = [new Row([4, 6])];
            if (choose(false, a, b).n !== 7 || choose(true, a, b).n !== 3) throw new Error("choice");
            const x = maybe(true, a, null);
            if (x === null || x.n !== 3 || maybe(false, a, null) !== null) throw new Error("optional");
            if (read(rows, 0, 1) !== 6 || read(rows, 0, 0) !== 4) throw new Error("indexed");
        }
        `,
        "borrowed-joins",
    );
});

test("owned text choices evaluate just the selected value and keep a failing arm conditional", () => {
    const source = `
        function production(first: boolean, second: boolean): string {
            return first ? "Interface" : second ? "Class" : "Parameters";
        }
        function failed(): string { throw new Error("unselected"); }
        function pick(ok: boolean, word: string): string {
            return ok ? word : failed();
        }
        export function main(): void {
            const item = production(false, true);
            const answer = pick(true, item);
            if (answer !== "Class" || item !== "Class") throw new Error("class");
            if (production(true, true) !== "Interface" || production(false, false) !== "Parameters")
                throw new Error("alternative");
        }`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(file => file.path.endsWith("entry.mojo")).text;
    assert.match(entry, /"Interface" if first else \(?["]Class["] if second else "Parameters"/);
    assert.equal(runOutput(files, "owned-text-choice"), "");
});

test("a read-only choice keeps the carrier of an optional and the reference to a record", () => {
    const source = `
        class Node implements Copy {
            n: int32;
            constructor(n: int32) { this.n = n; }
        }
        class Data {
            node: Node;
            constructor(node: Node) { this.node = node; }
        }
        function get(flag: boolean, a: Node, d: Data): int32 {
            const root = flag ? a : d.node;
            return root.n;
        }
        function optional(flag: boolean, a: Node | null, b: Node | null): int32 {
            const both = flag ? a : b;
            if (both === null) return 0;
            return both.n;
        }
        function read(row: Data | Node): int32 {
            if (is<Data>(row)) return row.node.n;
            return row.n;
        }
        class Access {
            private readonly data: borrow<Data, data>;
            constructor(data: Data) { this.data = data; }
            amount(): int32 { return read(this.data); }
        }
        export function main(): void {
            const a = new Node(5);
            const d = new Data(new Node(9));
            if (get(true, a, d) !== 5 || get(false, a, d) !== 9) throw new Error("record");
            if (optional(true, a, null) !== 5 || optional(false, a, null) !== 0) throw new Error("option");
            const access = new Access(d);
            if (access.amount() !== 9) throw new Error("field");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(code, /ref root = /);
    assert.match(code, /ref both = /);
    assert.equal(runOutput(files, "read-choices"), "");
});

test("owned field moves split fresh results and keep earlier observations valid", () => {
    const source = `
        class Row implements Copy {
            text: string;
            label: string;
            constructor(text: string, label: string) { this.text = text; this.label = label; }
        }
        function make(): Row { return new Row("word", "name"); }
        function select(first: boolean): string {
            const row = make();
            const text = row.text;
            if (text === "") return "";
            return first && text === "word" ? row.label : text;
        }
        export function main(): void {
            const word = make().text;
            if (word !== "word" || select(true) !== "name" || select(false) !== word) throw new Error("field");
        }`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(file => file.path.endsWith("entry.mojo")).text;
    assert.match(entry, /\.unpack\(\)/);
    assert.doesNotMatch(entry.slice(entry.indexOf("def main_entry")), /\w+\.text\^/);
    assert.equal(runOutput(files, "saved-record-projection"), "");
});

test("a nested transfer keeps siblings and loop replacements in their proper homes", () => {
    const source = `
        class Child implements Copy {
            text: string;
            n: int32;
            constructor(text: string) { this.text = text; this.n = 5; }
        }
        class Parent implements Copy {
            child: Child;
            tag: string;
            constructor(child: Child) { this.child = child; this.tag = "key"; }
        }
        function make(): Parent { return new Parent(new Child("value")); }
        function select(): string {
            let row = make();
            const word = row.child.text;
            const key = move(row.tag);
            row.tag = "new";
            if (row.child.n !== 5 || key !== "key" || row.tag !== "new") return "";
            return word;
        }
        function loop(): string {
            let row = make();
            let count: int32 = 0;
            while (true) {
                const key = row.tag;
                if (row.child.n !== 5) return "";
                if (count === 2) return key;
                row = make();
                count += 1;
            }
        }
        export function main(): void {
            const value = make().child.text;
            if (value !== "value" || select() !== value || loop() !== "key") throw new Error("nested");
        }`;
    runApplication(source, "nested-record-projection");
});

test("the owner of an end hook cannot lose a field permanently", () => {
    const source = `
        import { drop } from "lang:classes";
        class Row {
            text: string;
            constructor() { this.text = "live"; }
            @drop end(this: mut<Row>): void { this.text = ""; }
        }
        function take(): string { let row = new Row(); return move(row.text); }
        export function main(): void { take(); }`;
    assert.throws(() => projectsOf({ source }), /The case is refused:/);
});

test("a temporary move that refills its field keeps the complete record", () => {
    const source = `
        class Row {
            text: string;
            constructor() { this.text = "live"; }
        }
        function observe(row: Row): string { return row.text; }
        export function main(): void {
            let row = new Row();
            const old = move(row.text);
            row.text = "new";
            if (old !== "live" || observe(row) !== "new") throw new Error("whole");
        }`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(file => file.path.endsWith("entry.mojo")).text;
    assert.doesNotMatch(entry, /\.unpack\(\)/);
    assert.equal(runOutput(files, "refilled-whole-record"), "");
});

test("fallible arguments finish before guarded owners leave their homes", () => {
    runApplication(
        `
        import { drop } from "lang:classes";
        class Ticket {
            fail: boolean;
            constructor(fail: boolean) { this.fail = fail; }
            @drop end(this: mut<Ticket>): void { this.fail = false; }
        }
        class Label {
            text: string;
            constructor(fail: boolean) {
                if (fail) throw new Error("label");
                this.text = "ok";
            }
        }
        class Holder {
            ticket: Ticket | null;
            label: Label | null;
            constructor(ticket: owned<Ticket | null>, label: owned<Label | null>) {
                this.ticket = move(ticket);
                this.label = move(label);
            }
        }
        function make(fail: boolean): Holder {
            return new Holder(null, new Label(fail));
        }
        export function main(): void {
            let caught = false;
            try { make(true); } catch (e) { caught = true; }
            if (!caught) throw new Error("failure");
            const result = make(false);
            const label: borrow<Label | null> = result.label;
            if (label === null || label.text !== "ok") throw new Error("missing");
        }`,
        "guarded-argument",
    );
});

test("a string tested before a branch transfers into a rest array on the selected path", () => {
    runApplication(
        `
        function join(...items: Slice<string>): string { return \`\${items[0]}\${items[1]}\`; }
        function exists(path: string): boolean { return path === "a.x"; }
        function select(prefix: string): string {
            const base = join(prefix, ".");
            return exists(\`\${base}x\`) ? \`\${base}x\` : join(base, "y");
        }
        export function main(): void {
            if (select("a") !== "a.x" || select("b") !== "b.y") throw new Error("wrong result");
        }`,
        "string-rest-transfer",
    );
});

test("split homes survive sibling choices and a whole replacement in a loop", () => {
    runApplication(
        `
        class Pair implements Copy {
            left: string;
            right: string;
            constructor(left: string, right: string) { this.left = left; this.right = right; }
        }
        class Outer implements Copy {
            pair: Pair;
            constructor(pair: Pair) { this.pair = pair; }
        }
        function read(pair: Pair): string { return pair.right; }
        function branch(flag: boolean): string {
            const pair = new Pair("a", "b");
            return flag ? read(pair) : pair.left;
        }
        function choose(flag: boolean): string {
            const row = new Outer(new Pair("c", "d"));
            const a = flag ? row.pair.left : "";
            const b = flag ? row.pair.right : "";
            return a + b;
        }
        function advance(): string {
            let pair = new Pair("first", "old");
            let step = pair.left;
            while (step === "first") {
                pair = new Pair("second", "new");
                step = pair.left;
            }
            return pair.right;
        }
        export function main(): void {
            if (branch(true) !== "b" || branch(false) !== "a") throw new Error("branch");
            if (choose(true) !== "cd" || choose(false) !== "") throw new Error("choice");
            if (advance() !== "new") throw new Error("replacement");
        }`,
        "split-home-replacement",
    );
});

test("an optional field can be vacant on an exit and refilled before a whole transfer", () => {
    runApplication(
        `
        class Pair {
            text: string | null;
            saved: string;
            constructor(text: string | null) { this.text = text; this.saved = "a"; }
        }
        function send(pair: owned<Pair>): string {
            if (pair.text !== null) throw new Error("occupied");
            return pair.saved;
        }
        function close(pair: owned<Pair>): string {
            const text = pair.text;
            if (text === null) return pair.saved;
            pair.text = null;
            return send(move(pair)) + text;
        }
        export function main(): void {
            if (close(new Pair(null)) !== "a" || close(new Pair("b")) !== "ab") throw new Error("wrong");
        }`,
        "empty-optional-field",
    );
});

test("a prepend finishes reading its destination before replacement", () => {
    runApplication(
        `
        class Pair {
            left: string;
            right: string;
            constructor() { this.left = "alpha"; this.right = "beta"; }
            prepend(this: mut<Pair>, prefix: string): void {
                this.left = \`\${prefix}\${this.left}\`;
                this.right = \`\${prefix}\${this.left}\`;
            }
        }
        function digits(prefix: string): string {
            let text = "";
            for (let i: int32 = 0; i < 3; i += 1) {
                text = \`\${prefix}\${text}\`;
            }
            return text;
        }
        export function main(): void {
            let pair = new Pair();
            pair.prepend(".");
            if (pair.left !== ".alpha" || pair.right !== "..alpha") throw new Error("field");
            if (digits("0123456789") !== "012345678901234567890123456789") throw new Error("local");
        }`,
        "prepend-to-place",
    );
});

test("native loop headers keep the advance on each continue and after cleanup", () => {
    const source = `
        function count(n: int32): int32 {
            let total: int32 = 0;
            for (let depth: int32 = n; depth > 0; depth -= 1) {
                if (depth === 3) continue;
                if (depth === 1) break;
                total += depth;
            }
            for (let k: int32 = 0; k < n; k += 1) {
                if (k === 2) continue;
                total += k;
            }
            return total;
        }
        function width(text: string): int32 {
            let total: int32 = 0;
            for (const c of text) {
                if (c.code === 65) continue;
                total += 1;
            }
            return total;
        }
        function ended(n: int32): int32 {
            let seen: int32 = 0;
            for (let i: int32 = n; i > 0; i -= 1) {
                try {
                    if (i === 2) continue;
                    seen += 1;
                } finally {
                    seen += i;
                }
            }
            return seen;
        }
        export function main(): void {
            if (count(4) !== 10 || count(0) !== 0) throw new Error("advance");
            if (width("A🙂λ") !== 2 || width("") !== 0) throw new Error("scalars");
            if (ended(3) !== 8) throw new Error("finally");
        }`;
    const { files } = projectsOf({ source }).projects[0];
    const text = files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(text, /while depth > 0:/);
    assert.match(text, /while [^\n]+ < len\([^\n]+\.as_bytes\(\)\):/);
    assert.equal(runOutput(files, "native-loop-headers"), "");
});

test("the publication key chooses the constant even with another maker", () => {
    const program = `from tsonic_runtime.place import constantplace

def first() -> String:
    return "first"

def second() -> String:
    return "second"

def main():
    print(constantplace[String, "same-key", first]()[])
    print(constantplace[String, "same-key", second]()[])
    print(constantplace[String, "other-key", second]()[])
`;
    assert.equal(runOutput([], "constant-keys", program), "first\nfirst\nsecond\n");
});

test("two modules can declare and lend constants of the same name", () => {
    const input = (module, text) => ({ instance: "app", module, logical: module + ".ts", text });
    const choice = (name, word) => `
        const fallback = "${word} is longer than a short string";
        export function ${name}(s: string, take: boolean): borrow<string, s> {
            return take ? s : fallback;
        }
    `;
    const { files } = projectsOf({
        modules: [
            input(
                "entry",
                `
                import { first } from "./left";
                import { second } from "./right";
                export function main(): void {
                    const text = "local";
                    if(first(text,true) !== text || second(text,true) !== text) throw new Error("input");
                    if(first(text,false) !== "first is longer than a short string" ||
                       second(text,false) !== "second is longer than a short string") throw new Error("same key");
                }`,
            ),
            input("left", choice("first", "first")),
            input("right", choice("second", "second")),
        ],
        roots: [["app", "entry"]],
    }).projects[0];
    const keys = files.flatMap(file =>
        Array.from(file.text.matchAll(/programkey \+ "([^"\n]+\.fallback)"/g), match => match[1]),
    );
    assert.equal(keys.length, 2);
    assert.equal(new Set(keys).size, 2);
    const written = files.map(file => file.text).join("\n");
    assert.match(written, /StringSpan\[origin_of\(s\)\]/);
    assert.match(written, /withintext\[origin_of\(s\)\]\(StringSpan\(fallback\(\)\)\)/);
    assert.equal(runOutput(files, "constant-modules"), "");
});

test("identical module and class names in two package instances keep distinct addresses", () => {
    const definition = (instance, word) => ({
        instance,
        module: "tokens",
        logical: "tokens.ts",
        text: `
            class Token<T> {
                static readonly fallback: string = "${word} is longer than a short string";
                readonly value: T;
                constructor(value: owned<T>) { this.value=move(value); }
            }
            export function choose(s: string, take: boolean): borrow<string, s> {
                return take ? s : Token.fallback;
            }
        `,
    });
    const { files } = projectsOf({
        modules: [
            {
                instance: "app",
                module: "entry",
                logical: "entry.ts",
                text: `
                import { choose as first } from "earlier";
                import { choose as second } from "later";
                export function main(): void {
                    const local = "local";
                    if(first(local,false) !== "first is longer than a short string" ||
                       second(local,false) !== "second is longer than a short string") throw new Error("wrong version");
                }`,
            },
            definition("lib-one", "first"),
            definition("lib_one", "second"),
        ],
        maps: [
            ["app", "earlier", ["lib-one", "tokens"]],
            ["app", "later", ["lib_one", "tokens"]],
        ],
    }).projects[0];
    const keys = files.flatMap(file =>
        Array.from(file.text.matchAll(/programkey \+ "([^"\n]+\.token_fallback:[^"\n]+)"/g), match => match[1]),
    );
    assert.equal(keys.length, 2);
    assert.equal(new Set(keys).size, 2);
    assert.equal(runOutput(files, "constant-packages"), "");
});

test("read arguments borrow the declared constant and a returned owner copies it", () => {
    const { files } = projectsOf({
        source: `
class Terminal implements Copy {
 private readonly label: string;
 constructor(label: string){this.label=label;}
 same(other: Terminal): boolean {return this.label===other.label;}
}
const tokenLess=new Terminal("Less");
const tokenPlus=new Terminal("Plus");
function accepts(token: Terminal): boolean {return token.same(tokenLess)||token.same(tokenPlus);}
function makeToken(): Terminal { return tokenLess; }
export function main(): void { if(!accepts(makeToken())) throw new Error("failed"); }`,
    }).projects[0];
    const output = files.map(file => file.text).join("\n");
    assert.match(output, /token\.same\(token_less\(\)\) or token\.same\(token_plus\(\)\)/);
    assert.equal(output.match(/token_less\(\)\.copy\(\)/g)?.length, 1);
    assert.doesNotMatch(output, /token_plus\(\)\.copy\(\)/);
    assert.equal(runOutput(files, "constant-read"), "");
});

test("a pending read follows a record unpacked by a later call argument", () => {
    const source = `
        class Span implements Copy {
            readonly name: string;
            constructor(name: string) { this.name = name; }
        }
        class Detail implements Copy {
            readonly label: string;
            constructor(label: string) { this.label = label; }
        }
        function forward(detail: owned<Detail>): Detail { return move(detail); }
        class RecordValue {
            readonly span: Span;
            readonly detail: Detail;
            constructor(span: Span, detail: owned<Detail>) {
                this.span = span;
                this.detail = move(detail);
            }
            rebuild(this: owned<RecordValue>, choose: boolean): RecordValue {
                return choose ? new RecordValue(this.span, this.detail) : move(this);
            }
            nested(this: owned<RecordValue>, choose: boolean): RecordValue {
                return choose ? new RecordValue(this.span, forward(this.detail)) : move(this);
            }
        }
        function check(choose: boolean): void {
            const original = new RecordValue(new Span("left"), new Detail("right"));
            const next = move(original).rebuild(choose);
            const last = move(next).nested(choose);
            if (last.span.name !== "left" || last.detail.label !== "right") throw new Error("lost sibling");
        }
        export function main(): void { check(true); check(false); }`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(file => file.path.endsWith("entry.mojo")).text;
    assert.match(entry, /\.unpack\(\)/);
    assert.doesNotMatch(entry, /RecordValue\(this\.span,/);
    assert.equal(runOutput(files, "sibling-pending-read"), "");
});

test("a whole union stays a native read through a forwarding call and a local loan", () => {
    const source = `
        class First { text: string; constructor(text: string) { this.text = text; } }
        class Second { flag: boolean; constructor(flag: boolean) { this.flag = flag; } }
        type Item = First | Second;
        function matches(item: Item): boolean {
            return is<First>(item) && item.text === "one";
        }
        function forward(item: Item): boolean {
            const other: borrow<Item> = item;
            return matches(other);
        }
        function choose(first: boolean): Item {
            if (first) return new First("one");
            return new Second(false);
        }
        export function main(): void {
            const first = choose(true);
            const second = choose(false);
            if (!forward(first) || forward(second) || !matches(first)) throw new Error("whole");
        }`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(file => file.path.endsWith("entry.mojo")).text;
    assert.match(entry, /def forward\(item: Item\)/);
    assert.match(entry, /def matches\(item: Item\)/);
    assert.doesNotMatch(entry, /\.lent\(\)|\.copied\(\)/);
    assert.equal(runOutput(files, "whole-union-forward"), "");
});

test("a mixed union input can borrow an individual arm and a complete union", () => {
    const source = `
        class First { text: string; constructor(text: string) { this.text = text; } }
        class Second { flag: boolean; constructor(flag: boolean) { this.flag = flag; } }
        type Item = First | Second;
        function matches(item: Item): boolean {
            return is<First>(item) && item.text === "one";
        }
        function probe(first: First, other: Item): boolean { return matches(first) && !matches(other); }
        export function main(): void {
            const first = new First("one");
            const second: Item = new Second(false);
            if (!probe(first, second) || first.text !== "one") throw new Error("mixed");
        }`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(file => file.path.endsWith("entry.mojo")).text;
    assert.match(entry, /def matches\(var item: \w+Read\)/);
    const sourceFiles = files.map(file => file.text).join("\n");
    assert.match(
        sourceFiles,
        /payload: Variant\[Pointer\[First, Self\.origin_r\], Pointer\[Second, Self\.origin_r1\]\]/,
    );
    assert.match(entry, /item\.is_first\(\) and item\.read_first\(\)\[\]\.text/);
    assert.match(entry, /def read_first\(self\) -> Pointer\[First, Self\.origin_r\]/);
    assert.doesNotMatch(sourceFiles, /UnsafeAnyOrigin/);
    assert.doesNotMatch(sourceFiles, /item_(first|second): Optional\[Pointer/);
    assert.equal(runOutput(files, "mixed-union-forward"), "");
});

test("constant labels select a whole union, a mixed read and an owned optional by their actual representations", () => {
    const source = `
        type Item = string | int32 | null;
        function whole(value: Item): int32 {
            switch (value) {
                case null: return 1;
                default: return is<string>(value) ? 2 : 3;
            }
        }
        function mixed(value: Item): int32 {
            switch (value) {
                case null: return 4;
                default: return is<string>(value) ? 5 : 6;
            }
        }
        function optional(value: owned<string | null>): int32 {
            switch (value) {
                case null: return 7;
                case "one": return 8;
                default: return 9;
            }
        }
        export function main(): void {
            const word: Item = "one";
            const other: Item = 9;
            const empty: Item = null;
            if (whole(word) !== 2 || whole(other) !== 3 || whole(empty) !== 1) throw new Error("whole");
            if (mixed("one") !== 5 || mixed(other) !== 6 || mixed(null) !== 4) throw new Error("mixed");
            if (optional("one") !== 8 || optional(null) !== 7 || optional("other") !== 9) throw new Error("optional");
        }`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(file => file.path.endsWith("entry.mojo")).text;
    assert.match(entry, /value\.payload\.isa\[String\]\(\)/);
    assert.match(entry, /value\.is_string\(\)/);
    assert.match(entry, /elif value(?:_\d+)?\.value\(\) == "one"/);
    assert.doesNotMatch(entry, /UnsafeAnyOrigin/);
    assert.equal(runOutput(files, "carrier-labels"), "");
});

test("a union read passed through a return or field remains usable at a whole input", () => {
    const source = `
        class A implements Copy { readonly text: string; constructor(text: string) { this.text = text; } }
        class B implements Copy { readonly flag: boolean; constructor(flag: boolean) { this.flag = flag; } }
        type Item = A | B;
        class Box { current: Item; constructor(item: owned<Item>) { this.current = move(item); } }
        function first(items: Item[]): borrow<Item, items> { return items[0]; }
        function selected(items: Item[], fail: boolean): borrow<Item, items> {
            if (fail) throw new Error("empty");
            return first(items);
        }
        function protectedRead(items: Item[], fail: boolean): boolean {
            try { return inspect(selected(items, fail)); }
            catch (e) { return e.message === "empty"; }
        }
        function inspect(value: Item): boolean { return is<A>(value) && value.text === "one"; }
        export function main(): void {
            const items: Item[] = [new A("one")];
            const row = new Box(new B(false));
            if (!protectedRead(items, false) || !protectedRead(items, true)) throw new Error("protected");
            if (!inspect(first(items)) || inspect(row.current) || !inspect(items[0])) throw new Error("source");
        }`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(file => file.path.endsWith("entry.mojo")).text;
    assert.match(entry, /def first\(.*\).* -> Pointer\[Item, origin_of\(items\)\]/);
    assert.doesNotMatch(entry, /first_result\.copied\(\)/);
    assert.equal(runOutput(files, "read-through-result"), "");
});

test("read narrowing into another union converts only the surviving alternatives once", () => {
    const source = `
        class A { text: string; constructor(text: string) { this.text = text; } }
        class B { n: int32; constructor(n: int32) { this.n = n; } }
        class C { flag: boolean; constructor(flag: boolean) { this.flag = flag; } }
        type All = A | B | null;
        type Dest = A | B | C;
        function consume(word: Dest): int32 {
            if (is<A>(word)) return word.text === "first" ? 1 : 0;
            if (is<B>(word)) return word.n;
            return 3;
        }
        function check(item: All): int32 {
            if (item === null) return 4;
            return consume(item);
        }
        export function main(): void {
            const a: All = new A("first");
            const b: All = new B(2);
            const c = new C(true);
            const missing: All = null;
            if (check(a) !== 1 || check(b) !== 2 || consume(c) !== 3 || check(missing) !== 4) throw new Error("choice");
        }`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(file => file.path.endsWith("entry.mojo")).text;
    const check = entry.slice(entry.indexOf("def check(")).split("\n\ndef ")[0];
    assert.doesNotMatch(check, /AOrBRead\[|Pointer\[C,/);
    assert.match(check, /DestRead\[type_of\(loan\)\.origin_r, type_of\(loan\)\.origin_r1, ImmStaticOrigin\]/);
    assert.doesNotMatch(entry, /UnsafeAnyOrigin/);
    assert.equal(runOutput(files, "narrow-once"), "");
});

test("a saved replacement stays in its home until the checked installation", () => {
    const source = `
        import { drop } from "lang:classes";
        import { record, notes } from "./boundary";
        class Part {
            id: int32;
            constructor(id: int32) { this.id = id; }
            @drop end(this: mut<Part>): void { record(this.id); }
        }
        function replaceFirst(current: mut<Part | string | null>, other: mut<(Part | string)[]>): void {
            current = other.pop();
            if (!is<Part>(current)) throw new Error("missing");
            record(current.id);
        }
        function exercise(): void {
            let current: Part | string | null = new Part(1);
            let parts: (Part | string)[] = [new Part(2)];
            replaceFirst(current, parts);
        }
        export function main(): void {
            exercise();
            const log = notes();
            if (log.len() !== 3 || log[0] !== 1 || log[1] !== 2 || log[2] !== 2) throw new Error("install");
        }`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    const entry = files.find(file => file.path.endsWith("entry.mojo")).text;
    assert.match(
        entry,
        /\b(\w+)\.fill\([^\n]*other\.pop\(\)[^\n]*\)\s+takefrom\(current\)\.release\(\)\s+fillplace\(current, \1\.take\(\)\)/,
    );
    assert.equal(runOutput(files, "saved-replacement"), "");
});

test("an owned subset of a whole read copies only the surviving copyable alternatives", () => {
    const source = `
        class Mark implements Copy {
            readonly text: string;
            constructor(text: string) { this.text = text; }
        }
        class Trail {
            readonly first: Mark;
            readonly more: Mark[];
            constructor(first: Mark, more: owned<Mark[]>) { this.first = first; this.more = move(more); }
        }
        type Evidence = Mark | Trail | null;
        function selected(input: Evidence): Mark | null {
            if (is<Trail>(input)) return input.first;
            return input;
        }
        function valid(input: Evidence): boolean {
            const a = selected(input);
            const b = selected(input);
            return a !== null && b !== null && a.text === "ok" && b.text === "ok";
        }
        export function main(): void {
            const other: Mark[] = [];
            const short: Evidence = new Mark("ok");
            const long: Evidence = new Trail(new Mark("ok"), move(other));
            const empty: Evidence = null;
            if (!valid(short) || !valid(long) || selected(empty) !== null) throw new Error("copy");
        }`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(file => file.path.endsWith("entry.mojo")).text;
    const selected = entry.slice(entry.indexOf("def selected(")).split("\n\ndef ")[0];
    assert.match(selected, /def selected\(input: Evidence\)/);
    assert.doesNotMatch(selected, /\binput\^|takefrom\(input|input\.copy\(\)/);
    assert.equal(runOutput(files, "whole-read-subset"), "");
});

test("a stable copied arm supplies a whole union to a direct read", () => {
    const source = `
        import { Copy } from "lang:capabilities";
        class First implements Copy { readonly text: string; constructor(text: string) { this.text = text; } }
        class Second implements Copy { readonly text: string; constructor(text: string) { this.text = text; } }
        type Pair = First | Second;
        const fixed = new First("fixed");
        type Wider = First | Second | int32 | null;
        function widen(input: Pair): Wider { return input; }
        function value(item: Wider): string {
            if (is<First>(item)) return item.text;
            if (is<Second>(item)) return item.text;
            return "other";
        }
        export function main(): void {
            const first = new First("left");
            const second = new Second("right");
            if (value(widen(fixed)) !== "fixed") throw new Error("constant");
            if (value(widen(first)) !== "left" || value(widen(second)) !== "right") throw new Error("arm");
            if (first.text !== "left" || second.text !== "right") throw new Error("owner");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.match(code, /def widen\(input: Pair\)/);
    assert.doesNotMatch(code, /\bwiden\(PairRead/);
    assert.equal(runOutput(files, "stable-union-arm"), "");
});
