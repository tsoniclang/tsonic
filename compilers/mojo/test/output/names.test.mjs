import { emitInstalled, generated, buildInstalled } from "../command/installed.mjs";
import { limited } from "../support/build.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { projectsOf } from "../support/emission.mjs";
import { runOutput } from "../support/output.mjs";

test("imports share a declaration and preserve an explicit rename across a local collision", () => {
    const moduleOf = (module, text) => ({
        instance: "app",
        module,
        logical: module + ".ts",
        path: "src/" + module + ".ts",
        text,
    });
    const long = ["first", "second", "third", "fourth"].map(word => word + "DistinctLongExportedName");
    const names = ["amount", "extra", ...long];
    const helpers = names.map((word, i) => `export function ${word}(): int32 { return ${i + 1}; }`).join("\n");
    const entry = `import { amount as base, extra, ${long.join(", ")} } from "./numbers.js";
function amount(): int32 { return 100; }
export function main(): void {
    if (amount() + base() + extra() + ${long.map(name => name + "()").join(" + ")} !== 121) throw new Error("imports");
}`;
    const modules = [moduleOf("entry", entry), moduleOf("numbers", helpers)];
    const { files } = projectsOf({ modules }).projects[0];
    const code = files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.equal(code.match(/^from tsonic_program\.app\.numbers import /gm)?.length, 1);
    assert.match(code, /from tsonic_program\.app\.numbers import \(\n/);
    assert.match(code, /amount as base,/);
    assert.match(code, /base\(\)/);
    assert.match(code, /^def amount\(/m);
    assert.equal(runOutput(files, "grouped-imports"), "");
});

for (const styled of [true, false]) {
    test(`the native program uses ${styled ? "default" : "source"} spelling for paths, aliases, fields, methods and locals`, () => {
        const moduleOf = (module, text) => ({
            instance: "app",
            module,
            logical: module + ".ts",
            path: "src/" + module + ".ts",
            text,
        });
        const modules = [
            moduleOf(
                "entry",
                `import { server_info as endpoint_data, lastHTTP as readHTTP } from "./netClient";
export function main(): void {
    const userId: int32 = 14;
    const user_id: int32 = 6;
    const myServer: endpoint_data = readHTTP(userId, user_id);
    if (myServer.readValue() !== 146 || myServer.httpPort !== 14) throw new Error("names");
}`,
            ),
            moduleOf(
                "netClient",
                `export class server_info {
    httpPort: int32;
    http_port: int32;
    constructor(firstPort: int32, secondPort: int32) {
        this.httpPort = firstPort;
        this.http_port = secondPort;
    }
    readValue(): int32 { return this.httpPort * 10 + this.http_port; }
}
export function lastHTTP(firstPort: int32, secondPort: int32): server_info {
    return new server_info(firstPort, secondPort);
}`,
            ),
        ];
        const content = styled ? { modules } : { modules, styleNames: false };
        const { files } = projectsOf(content).projects[0];
        const target = styled ? "net_client" : "netClient";
        const entry = files.find(file => file.path.endsWith("/entry.mojo")).text;
        const code = files.find(file => file.path.endsWith("/" + target + ".mojo")).text;
        assert.ok(entry.includes("from tsonic_program.app." + target + " import "));
        assert.ok(entry.includes(styled ? "last_http as read_http" : "lastHTTP as readHTTP"));
        assert.ok(entry.includes(styled ? "ServerInfo as EndpointData" : "server_info as endpoint_data"));
        assert.ok(entry.includes(styled ? "my_server.read_value()" : "myServer.readValue()"));
        assert.ok(code.includes(styled ? "struct ServerInfo" : "struct server_info"));
        assert.ok(code.includes(styled ? "var http_port_field:" : "var httpPort:"));
        assert.ok(code.includes("var http_port:"));
        assert.ok(code.includes(styled ? "first_port:" : "firstPort:"));
        assert.equal(runOutput(files, "style-" + target), "");
    });
}

test("one explicit local rename wins over an earlier import through a re-export", () => {
    const modules = [
        [
            "entry",
            `import { measure } from "./publicApi";
import { amount as total } from "./numbers";
export function main(): void {
    if (measure() + total() !== 12) throw new Error("aliases");
}`,
        ],
        ["publicApi", 'export { amount as measure } from "./numbers";'],
        ["numbers", "export function amount(): int32 { return 6; }"],
    ].map(([module, text]) => ({
        instance: "app",
        module,
        logical: module + ".ts",
        path: "src/" + module + ".ts",
        text,
    }));
    const { files } = projectsOf({ modules }).projects[0];
    const code = files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.equal(code.match(/\bamount as total\b/g)?.length, 1);
    assert.equal(code.match(/\btotal\(\)/g)?.length, 2);
    assert.doesNotMatch(code, /\bmeasure\b/);
    assert.equal(runOutput(files, "local-rename"), "");
});

test("a saved loan uses the original local for a later call and iteration", () => {
    const source = `
        class Entry {
            text: string;
            constructor(text: string) { this.text = text; }
        }
        function record(items: mut<Entry[]>, name: string): void {
            items.push(new Entry(name));
        }
        export function main(): void {
            let rows: Entry[] = [];
            rows.push(new Entry("one"));
            record(rows, "two");
            let order = "";
            for (const row of rows) {
                const saved = row.text;
                order += saved;
            }
            if (order !== "onetwo") throw new Error("loan");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.doesNotMatch(code, /\bref \w+ = (?:rows|items|name)\s*$/m);
    assert.match(code, /\bvar saved(?:: String)? = row\.text\.copy\(\)/);
    assert.equal(runOutput(files, "saved-local-loan"), "");
});

test("nested generic names preserve each parameter through optional fields, calls and lists", () => {
    const source = `
        import { Copy } from "lang:capabilities";
        class Id<T> implements Copy {
            readonly index: uint32;
            constructor(index: uint32) { this.index = index; }
        }
        class Change<K,V> implements Copy {
            readonly key: Id<K>;
            readonly before: Id<V> | null;
            constructor(key: Id<K>, before: Id<V> | null) {
                this.key = key;
                this.before = before;
            }
        }
        class Facts<K,V> {
            values: (Id<V> | null)[];
            log: Change<K,V>[];
            constructor() { this.values = []; this.log = []; }
            append(this: mut<Facts<K,V>>, key: Id<K>, value: Id<V> | null): void {
                this.log.push(new Change<K,V>(key, value));
                this.values.push(value);
            }
            last(): Id<V> | null { return this.values[0]; }
        }
        function index<T>(item: Id<T> | null): uint32 {
            if (item === null) return 0;
            return item.index;
        }
        function run<K,V>(key: Id<K>, item: Id<V> | null): uint32 {
            let data = new Facts<K,V>();
            data.append(key, item);
            const previous: Id<V> | null = data.last();
            return index(previous) + data.log[0].key.index + index(data.log[0].before);
        }
        export function main(): void {
            const a = new Id<int32>(3);
            const b = new Id<boolean>(5);
            if (run<int32,int32>(a, a) !== 9 || run<boolean,int32>(b, a) !== 11 ||
                run<int32,boolean>(a, b) !== 13 || run<boolean,boolean>(b, null) !== 5) throw new Error("positions");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.match(code, /struct Id\[/);
    assert.match(code, /struct Change\[K: .*, V: .*\]/);
    assert.match(code, /var key: Id\[Self\.K\]/);
    assert.match(code, /var before: Optional\[Id\[Self\.V\]\]/);
    assert.match(code, /var values: List\[Optional\[Id\[/);
    assert.equal(runOutput(files, "nested-nominal"), "");
});

test("an independent method keeps its type parameter distinct from its owner's first parameter", () => {
    const source = `
        import { Copy } from "lang:capabilities";
        class Key<T> implements Copy {
            readonly n: uint32;
            constructor(n: uint32) { this.n = n; }
        }
        class Pair<K,V> {
            left: Key<K>;
            right: Key<V>;
            constructor(left: Key<K>, right: Key<V>) { this.left = left; this.right = right; }
        }
        class Start<K> {
            key: Key<K>;
            constructor(key: Key<K>) { this.key = key; }
            pair<V>(right: Key<V>): Pair<K,V> { return new Pair<K,V>(this.key, right); }
        }
        export function main(): void {
            const a = new Key<int32>(7);
            const b = new Key<boolean>(13);
            const x = new Start<int32>(a);
            const y = new Start<boolean>(b);
            if (x.pair(a).right.n !== 7 || x.pair(b).right.n !== 13 ||
                y.pair(a).left.n !== 13 || y.pair(b).right.n !== 13) throw new Error("parameters");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.match(code, /def pair\[K: .*V: .*\].*Start\[K\].*Key\[V\].*Pair\[K, V\]/);
    assert.equal(runOutput(files, "method-parameters"), "");
});

test("a simple owned optional choice preserves the selected call without an intermediate result", () => {
    const source = `
        import { mut } from "lang:ownership";
        class Child {
            readonly first: uint32;
            constructor(first: uint32) { this.first = first; }
        }
        class Events {
            calls: uint32;
            constructor() { this.calls = 0; }
            next(this: mut<this>): Child {
                this.calls += 1;
                return new Child(this.calls);
            }
        }
        function choose(events: mut<Events>, selected: boolean): uint32 {
            const result = selected ? events.next() : null;
            return result === null ? 0 : result.first;
        }
        function reverse(events: mut<Events>, absent: boolean): Child | null {
            return absent ? null : events.next();
        }
        export function main(): void {
            let events = new Events();
            if (choose(events, false) !== 0 || choose(events, true) !== 1) throw new Error("choice");
            if (reverse(events, true) !== null || events.calls !== 1) throw new Error("eager");
            const item = reverse(events, false);
            if (item === null || item.first !== 2 || events.calls !== 2) throw new Error("reverse");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.match(code, /var result: Optional\[Child\] = events\.next\(\) if selected else None/);
    assert.match(code, /return None if absent else events\.next\(\)/);
    assert.equal(runOutput(files, "optional-choice"), "");
});

test("a generic struct with a loan keeps its origin after the type variables", () => {
    const source = `
        import { Copy } from "lang:capabilities";
        class Key<T> implements Copy {
            readonly index: uint32;
            constructor(index: uint32) { this.index = index; }
        }
        class Table {
            readonly offset: uint32;
            constructor(offset: uint32) { this.offset = offset; }
        }
        class Entry<T> {
            private readonly table: borrow<Table, table>;
            readonly key: Key<T>;
            constructor(table: Table, key: Key<T>) { this.table = table; this.key = key; }
            position(): uint32 { return this.table.offset + this.key.index; }
        }
        export function main(): void {
            const table = new Table(4);
            const left = new Entry<boolean>(table, new Key<boolean>(9));
            const right = new Entry<int32>(table, new Key<int32>(12));
            if (left.position() !== 13 || right.position() !== 16) throw new Error("entries");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.match(code, /struct Entry\[T: .*, origin_r: ImmOrigin\]/);
    assert.match(code, /def __init__\(out self, ref\[Self\.origin_r\] table: Table, key: Key\[Self\.T\]\):/);
    assert.equal(runOutput(files, "generic-loan"), "");
});

test("read text takes static bytes or lends a field and keeps a String at an escaping address", () => {
    const source = `
        import { borrow } from "lang:ownership";
        class Message {
            readonly text: string;
            constructor(text: string) { this.text = text; }
        }
        function matches(word: string): boolean { return word === "LParen"; }
        function relay(word: string): boolean { return matches(word); }
        function maybe(word: string | null): boolean { return word !== null && matches(word); }
        function alternative(value: string | Message): boolean {
            if (is<Message>(value)) return matches(value.text);
            return matches(value);
        }
        function select(test: boolean, left: string, right: string): boolean {
            return matches(test ? left : right);
        }
        function fallback(word: string | null, other: string): boolean {
            return matches(word ?? other);
        }
        function widen(word: string): boolean { return maybe(word) && alternative(word); }
        function retain(word: string): string { return word; }
        function link(word: string): borrow<string, word> { return word; }
        function echo<T>(value: T): borrow<T, value> { return value; }
        export function main(): void {
            const message = new Message("LParen");
            const local = "LParen";
            if (!relay("LParen") || !relay(local) || !relay(message.text)) throw new Error("read");
            if (!select(true, local, "RParen") || select(false, local, "RParen")) throw new Error("select");
            if (!fallback(local, "RParen") || !fallback(null, local) || fallback("RParen", local)) throw new Error("fallback");
            if (!widen(message.text) || widen("RParen") || !alternative(message)) throw new Error("widen");
            if (link(local) !== local || echo<string>(local) !== local) throw new Error("place");
            if (retain(message.text) !== "LParen" || matches("RParen")) throw new Error("owner");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.match(code, /def matches\(word: StringSpan\)/);
    assert.match(code, /def relay\(word: StringSpan\)[^\n]*\n +return matches\(word\)/);
    assert.match(code, /def link\(word: String\)/);
    assert.match(code, /relay\("LParen"\)/);
    assert.match(code, /relay\(message\.text\)/);
    assert.match(code, /Optional\[StringSpan\[/);
    assert.match(code, /Variant\[[^\n]*StringSpan\[/);
    const body = code.match(/def widen\([^\n]+(?:\n +[^\n]+)+/);
    assert.ok(body);
    assert.doesNotMatch(body[0], /\bString\(/);
    assert.equal(runOutput(files, "span-input"), "");
});

test("generic text loans keep the element address and a self-reading call finishes before assignment", () => {
    const source = `
        import { borrow } from "lang:ownership";
        class Message {
            readonly text: string;
            constructor(text: string) { this.text = text; }
        }
        function first<T>(rows: T[]): borrow<T, rows> { return rows[0]; }
        function both(a: string, b: string): string { return \`\${a}\${b}\`; }
        function matches(word: string): boolean { return word === "left"; }
        export function main(): void {
            const words: string[] = ["left"];
            const messages: Message[] = [new Message("right")];
            if (!matches(first<string>(words))) throw new Error("loan");
            let text = "start";
            text = both(text, first<string>(words));
            text = both(first<Message>(messages).text, text);
            if (text !== "rightstartleft") throw new Error("assignment");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.doesNotMatch(code, /\btext = both\([^\n]*\btext\b/);
    assert.match(code, /def first\[T: Movable\]\(rows: List\[T\]\) raises Failure -> ReadOf\[T, origin_of\(rows\)\]:/);
    assert.equal((code.match(/def first\b/g) ?? []).length, 1);
    assert.match(code, /return rebind_var\[ReadOf\[T, origin_of\(rows\)\]\]\(lendany\(rows\[/);
    assert.equal(runOutput(files, "generic-text-loan"), "");
});

test("text reads from list elements, map keys and stored views do not create String owners", async () => {
    const source = `
        import { Map } from "common:collections";
        class View {
            readonly word: borrow<string, word>;
            constructor(word: string) { this.word = word; }
        }
        function matches(word: string): boolean { return word === "a long text with storage"; }
        function through(view: View): borrow<string, view> { return view.word; }
        function inspect(words: string[], table: Map<string, string>): boolean {
            if (!matches(words[0])) return false;
            const view = new View(words[0]);
            if (!matches(through(view))) return false;
            const match: borrow<string | null> = table.get(words[0]);
            if (match === null || !matches(match)) return false;
            for (const entry of table) {
                if (!matches(entry.key) || !matches(entry.value)) return false;
            }
            return true;
        }
        function own(view: View): string { return through(view); }
        export function main(): void {
            const text = "a long text with storage";
            const words: string[] = [text];
            let table = new Map<string, string>();
            table.set(text, text);
            if (!inspect(words, table)) throw new Error("read");
            const view = new View(text);
            if (own(view) !== text) throw new Error("copy");
        }
    `;
    const app = await emitInstalled("stored-text-reads", { "main.ts": source });
    const code = generated(app);
    assert.match(code, /def through\([^\n]*\) -> StringSpan\[/);
    const body = code.match(/def inspect\([^\n]+(?:\n +[^\n]+)+/);
    assert.ok(body);
    assert.doesNotMatch(body[0], /\bString\(/);
    const result = limited(await buildInstalled(app, ["--no-optimization"]), []);
    assert.equal(result.code, 0, result.errors);
    assert.equal(result.out, "");
});

test("one generic direct release carries the payload error while optional cleanup stays distinct", () => {
    const source = `
        import { drop } from "lang:classes";
        import { record, notes } from "./boundary";
        class First {
            id: int32;
            constructor(id: int32) { this.id = id; }
            @drop close(this: mut<First>): void { record(this.id); }
        }
        class Second {
            id: int32;
            constructor(id: int32) { this.id = id; }
            @drop close(this: mut<Second>): void { record(this.id); }
        }
        class Box<T> {
            item: origins<T, item>;
            constructor(item: owned<T>) { this.item = move(item); }
        }
        function consume(): void {
            const one = new Box<First>(new First(1));
            const two = new Box<Second>(new Second(2));
            const three = new Box<First | null>(new First(3));
            const four = new Box<Second | null>(new Second(4));
        }
        export function main(): void {
            consume();
            const order = notes();
            if (order.len() !== 4 || order[0] !== 4 || order[1] !== 3 || order[2] !== 2 || order[3] !== 1) {
                throw new Error("release");
            }
        }`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    const entry = files.find(file => file.path.endsWith("entry.mojo")).text;
    assert.equal(entry.match(/^struct Box\b/gm)?.length, 1);
    assert.match(
        entry,
        /^struct Box\[T: Movable\]\(Planned, Deinitable where conforms_to\(T, Deinitable\)\):\n    var item: Self\.T$/m,
    );
    assert.match(
        entry,
        /^    def release\[E: Raised = Never\]\(deinit self\) raises E:\n        end\(self\.item\^\)$/m,
    );
    assert.match(
        entry,
        /^    four\^\.release\(\)\n    three\^\.release\(\)\n    two\^\.release\(\)\n    one\^\.release\(\)$/m,
    );
    assert.equal(runOutput(files, "shared-release"), "");
});

test("one definition serves movable and copyable arguments by its weakest bound", () => {
    const source = `
        import { Copy } from "lang:capabilities";
        class Plain { name: string; constructor(name: owned<string>) { this.name = move(name); } }
        class Point implements Copy { readonly x: int32; constructor(x: int32) { this.x = x; } }
        class Box<T> {
            item: origins<T, item>;
            constructor(item: owned<T>) { this.item = move(item); }
        }
        function named(box: Box<Plain>): boolean { return box.item.name === "one"; }
        function x(box: Box<Point>): int32 { return box.item.x; }
        export function main(): void {
            const one = new Box<Plain>(new Plain("one"));
            const two = new Box<Point>(new Point(2));
            if (!named(one) || x(two) !== 2) throw new Error("items");
        }`;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.equal(code.match(/^struct Box\w*\[/gm)?.length, 1);
    assert.match(code, /^struct Box\[T: Movable & Deinitable\]\(Movable/m);
    assert.equal(runOutput(files, "weakest-bound"), "");
});

test("static requirements share a native trait and preserve each method's effect", () => {
    const source = `
        interface Rule { score(n: int32): int32; }
        class First implements Rule {
            score(n: int32): int32 { return n; }
        }
        class Second implements Rule {
            score(n: int32): int32 { if (n < 0) throw new Error("negative"); return n + 1; }
        }
        function ask<R extends Rule>(rule: R, n: int32): int32 {
            if (n === 123) throw new Error("stop");
            return rule.score(n);
        }
        function direct(n: int32): int32 { return new First().score(n); }
        export function main(): void {
            if (ask(new First(), 2) !== 2 || ask(new Second(), 3) !== 4 || direct(-2) !== -2) throw new Error("selection");
            try { ask(new Second(), -1); } catch (error) { return; }
            throw new Error("propagation");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.equal((code.match(/trait Rule\b/g) ?? []).length, 1, code);
    assert.match(code, /def ask\[R: [^\n]*Rule, origin_rule: ImmOrigin = ImmStaticOrigin\]\(rule: ReadOf\[R, origin_rule\]/);
    assert.equal((code.match(/def ask\b/g) ?? []).length, 1);
    assert.match(code, /def score\(self, n: Int32\) raises Failure -> Int32: \.\.\./);
    assert.match(code, /def direct\(n: Int32\) -> Int32:/);
    assert.equal(runOutput(files, "static-requirement"), "");
});

test("associated arguments belong to the witness in free functions and dependent receivers", () => {
    const source = `
        interface Rule<Key> { score(n: Key): int32; }
        interface Compare<Key> { compare(n: Key): int32; }
        class Numbers implements Rule<int32>, Compare<int32> {
            score(n: int32): int32 { return n; }
            compare(n: int32): int32 { return n + 1; }
        }
        class Flags implements Rule<boolean>, Compare<boolean> {
            score(n: boolean): int32 { return n ? 7 : 9; }
            compare(n: boolean): int32 { return n ? 11 : 13; }
        }
        class Forward<K> {
            item: origins<K, item>;
            constructor(item: owned<K>) { this.item = move(item); }
            run<R extends Rule<K> & Compare<K>>(rule: R): int32 {
                return rule.score(this.item) + rule.compare(this.item);
            }
        }
        function use<K, R extends Rule<K>>(rule: R, n: K): int32 { return rule.score(n); }
        export function main(): void {
            const numbers = new Numbers();
            const flags = new Flags();
            const number = new Forward<int32>(3);
            const flag = new Forward<boolean>(true);
            if (number.run(numbers) !== 7 || flag.run(flags) !== 18) throw new Error("method");
            if (use<int32, Numbers>(numbers, 2) !== 2 || use<boolean, Flags>(flags, false) !== 9) throw new Error("free");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.equal((code.match(/trait Rule\b/g) ?? []).length, 1, code);
    assert.match(code, /def use\[R: .*Rule.*\]\(rule: ReadOf\[R, origin_rule\], n: R\.Key\)/, code);
    assert.match(code, /def run\[R: .*\].*Forward\[R\.Key\]/);
    assert.match(code, /def score\(self, n: Self\.Key\)/);
    assert.equal((code.match(/comptime Key = /g) ?? []).length, 2);
    assert.equal(runOutput(files, "associated-requirements"), "");
});

test("generic declaration home precedes the aliases of individual applications", () => {
    const moduleOf = (module, text) => ({
        instance: "app",
        module,
        logical: module + ".ts",
        path: "src/" + module + ".ts",
        text,
    });
    const ids = moduleOf(
        "identity",
        `
        export class Id<Row> {
            position: uint32;
            constructor(position: uint32) { this.position = position; }
            number(): uint32 { return this.position; }
        }
    `,
    );
    const entry = moduleOf(
        "entry",
        `
        import { Id } from "./identity.js";
        class A {}
        class B {}
        type FirstId = Id<A>;
        type SecondId = Id<B>;
        export function main(): void {
            const a: FirstId = new Id<A>(3);
            const b: SecondId = new Id<B>(5);
            if (a.number() + b.number() !== 8) throw new Error("home");
        }
    `,
    );
    const { files } = projectsOf({ modules: [entry, ids] }).projects[0];
    const code = files.find(file => file.path.endsWith("/identity.mojo")).text;
    assert.match(code, /^struct Id\[Row: /m, code);
    assert.doesNotMatch(code, /import .*entry|struct (?:FirstId|SecondId)/);
    assert.equal(
        (
            files
                .map(file => file.text)
                .join("\n")
                .match(/^struct Id\[/gm) ?? []
        ).length,
        1,
    );
    assert.equal(runOutput(files, "generic-home"), "");
});

test("an interior read keeps the receiver live and a choice preserves both input origins", () => {
    const source = `
        class Message {
            readonly text: string;
            constructor(text: string) { this.text = text; }
        }
        class Table {
            readonly rows: Message[];
            constructor(rows: owned<Message[]>) { this.rows = move(rows); }
            row(i: uint32): borrow<Message, this> { return this.rows[i]; }
            first(): borrow<Message, this> { return this.row(0); }
        }
        function pick(first: boolean, a: Message, b: Message): borrow<Message, a | b> {
            if (first) return a;
            return b;
        }
        function same(text: string): boolean { return text === "a heap backed message that needs a live owner"; }
        export function main(): void {
            const table = new Table([new Message("a heap backed message that needs a live owner")]);
            const other = new Message("different heap backed message that needs a live owner");
            if (!same(pick(true, table.first(), other).text)) throw new Error("first");
            if (!same(pick(false, other, table.row(0)).text)) throw new Error("second");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.match(code, /def row\(self, .* -> Pointer\[Message, origin_of\(self\)\]/);
    assert.match(code, /return within\[origin_of\(self\)\]\(self\.rows\[/);
    assert.match(code, /def pick\(.* -> Pointer\[Message, origin_of\(a, b\)\]/);
    assert.equal(runOutput(files, "origin-choice"), "");
});

test("a changed list projection keeps the originating mutable input", () => {
    const source = `
        class Counter {
            n: int32;
            constructor(n: int32) { this.n = n; }
        }
        function first(rows: mut<Counter[]>): mut<Counter, rows> { return rows[0]; }
        export function main(): void {
            let rows: Counter[] = [new Counter(3)];
            first(rows).n = 11;
            if (rows[0].n !== 11) throw new Error("update");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.match(code, /def first\(mut rows: .* -> Pointer\[Counter, origin_of\(rows\)\]/);
    assert.match(code, /return withinmut\[origin_of\(rows\)\]\(rows\[/);
    assert.equal(runOutput(files, "mutable-origin"), "");
});

test("a projection of a saved loan keeps the input that the loan came from", () => {
    const source = `
        class Counter {
            n: int32;
            constructor(n: int32) { this.n = n; }
        }
        class Row {
            counter: Counter;
            constructor(n: int32) { this.counter = new Counter(n); }
        }
        class Table {
            rows: Row[];
            constructor() { this.rows = [new Row(3)]; }
            read(at: uint32): borrow<Counter, this> {
                const row: borrow<Row> = this.rows[at];
                return row.counter;
            }
            change(this: mut<Table>, at: uint32): mut<Counter, this> {
                let row: mut<Row> = this.rows[at];
                return row.counter;
            }
        }
        export function main(): void {
            let table = new Table();
            table.change(0).n = 11;
            if (table.read(0).n !== 11) throw new Error("update");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.match(code, /def read\(self, .* -> Pointer\[Counter, origin_of\(self\)\]/);
    assert.match(code, /def change\(mut self, .* -> Pointer\[Counter, origin_of\(self\)\]/);
    assert.equal(runOutput(files, "saved-loan"), "");
});

test("a text stays a view through a stored loan and through a helper that stores it in a local", () => {
    const source = `
        class Token {
            readonly source: borrow<string, source>;
            constructor(source: string) { this.source = source; }
            same(other: string): boolean { return this.source === other; }
        }
        class Scanner {
            token: origins<Token, source>;
            constructor(source: string) { this.token = new Token(source); }
        }
        function same(source: string): boolean {
            const token = new Token(source);
            return token.same("four");
        }
        function both(source: string): boolean {
            const scanner = new Scanner(source);
            return scanner.token.same("four") && same(source);
        }
        export function main(): void { if (!both("four")) throw new Error("text"); }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.match(code, /def same\(source: StringSpan\)/);
    assert.match(code, /def both\(source: StringSpan\)/);
    assert.doesNotMatch(code, /String\(source\)/);
    assert.equal(runOutput(files, "stored-view"), "");
});

test("the typed result cannot shorten an unrelated input or local to its named owner", () => {
    for (const wrong of ["return other;", "const local = new Row(other.text); return local;"]) {
        const source = `
            class Row { readonly text: string; constructor(text: string) { this.text = text; } }
            export function select(input: Row, other: Row): borrow<Row, input> { ${wrong} }
        `;
        assert.throws(() => projectsOf({ source, library: true }), /The case is refused/);
    }
});

test("constructors retain the input reference and infer the class origin at each use", () => {
    const source = `
        class Item { readonly text: string; constructor(text: string) { this.text = text; } }
        class Holder {
            readonly item: borrow<Item, input>;
            constructor(input: Item) { this.item = input; }
            current(): borrow<Item, this> { return this.item; }
        }
        function through(h: Holder): borrow<Item, h> { return h.item; }
        class View {
            readonly word: borrow<string, word>;
            constructor(word: string) { this.word = word; }
        }
        function look(view: View): borrow<string, view> { return view.word; }
        export function main(): void {
            const item = new Item("a heap allocated message with a long lifetime");
            const holder = new Holder(item);
            const view = new View(item.text);
            if (through(holder).text !== holder.current().text) throw new Error("holder");
            if (look(view) !== item.text) throw new Error("view");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.match(code, /def __init__\(out self, ref\[Self\.origin_r\] input: Item\)/);
    assert.match(code, /var holder = Holder\(item\)/);
    assert.match(code, /def through\(h: Holder\) -> Pointer\[Item, origin_of\(h\)\]/);
    assert.match(code, /def __init__\(out self, word: StringSpan\[Self\.origin_r\]\)/);
    assert.doesNotMatch(code, /UnsafeAnyOrigin|placeas\[/);
    assert.equal(runOutput(files, "stored-owner"), "");
});
