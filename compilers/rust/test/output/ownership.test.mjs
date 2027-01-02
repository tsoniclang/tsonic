import assert from "node:assert/strict";
import test from "node:test";
import { checkClient, emit } from "./source.mjs";
import { checkReadParameters } from "../architecture/read-parameters.mjs";

function compile(text) {
    const { project, diagnostic } = emit(text);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const body = project.files.find(row => row.path === "app/main.rs").text;
    return { project, body };
}

test("a first argument copies its source before a nested argument moves it", () => {
    const { project, body } = compile(`
import { Copy } from "lang:capabilities";
class Member implements Copy {
    readonly name: string;
    readonly index: uint32 | null;
    constructor(name: owned<string>, index: uint32 | null) { this.name = name; this.index = index; }
}
class Subject implements Copy {
    readonly value: string;
    readonly index: uint32 | null;
    constructor(member: Member | null) {
        this.value = member === null ? "" : member.name;
        this.index = member === null ? null : member.index;
    }
}
class Named implements Copy {
    readonly name: string;
    readonly subject: Subject;
    constructor(name: owned<string>, subject: Subject) { this.name = name; this.subject = subject; }
}
function indexed(name: owned<string>, index: uint32): Named {
    return new Named(name, new Subject(new Member(name, index)));
}
function plain(name: owned<string>): Named {
    return new Named(name, new Subject(new Member(name, null)));
}
export function run(): boolean {
    const one = indexed("kept", 5);
    const two = plain("plain");
    return one.subject.value === one.name && one.name === "kept" && (one.subject.index ?? 0) === 5
        && two.subject.value === two.name && two.name === "plain" && two.subject.index === null;
}`);
    for (const name of ["indexed", "plain"]) {
        const fn = body.match(new RegExp("fn " + name + "\\([^]*?\\n\\}"))?.[0];
        assert.ok(fn, body);
        const copy = fn.indexOf("name.to_owned()");
        const nested = fn.indexOf("Member::new(");
        assert.ok(copy >= 0 && copy < nested, fn);
        assert.equal(fn.match(/name\.to_owned\(\)/g)?.length, 1, fn);
    }
    checkClient(project, "assert!(library::run());");
});

test("a dying string moves into an owned constructor and a live string copies once", () => {
    const { body, project } = compile(`
class Holder {
    readonly text: string;
    constructor(text: owned<string>) { this.text = text; }
}
function last(text: owned<string>): boolean {
    const h = new Holder(text);
    return h.text === "last";
}
function live(text: owned<string>): boolean {
    const h = new Holder(text);
    return h.text === text;
}
export function run(): boolean { return last("last") && live("live"); }`);
    const last = body.match(/fn last\([^]*?\n\}/)?.[0];
    const live = body.match(/fn live\([^]*?\n\}/)?.[0];
    assert.ok(last && live, body);
    assert.doesNotMatch(last, /\.to_owned\(\)|\.clone\(\)/);
    assert.equal(live.match(/text\.to_owned\(\)/g)?.length, 1, live);
    checkClient(project, "assert!(library::run());");
});

test("a stored optional string moves the chosen owner and preserves later reads", () => {
    const { body, project } = compile(`
class Holder {
    readonly text: string | null;
    constructor(text: owned<string | null>) { this.text = text; }
}
function take(text: owned<string>): boolean {
    const h = new Holder(text);
    return h.text !== null && h.text === "some";
}
function keep(text: owned<string>): boolean {
    const h = new Holder(text);
    return h.text !== null && h.text === text;
}
function forward(text: owned<string | null>): boolean {
    const h = new Holder(text);
    return h.text === null;
}
export function run(): boolean { return take("some") && keep("saved") && forward(null) && !forward("set"); }`);
    for (const name of ["take", "forward", "new"]) {
        const fn = body.match(new RegExp("fn " + name + "\\([^]*?\\n\\s*\\}"))?.[0];
        assert.ok(fn, body);
        assert.doesNotMatch(fn, /\.to_owned\(\)|\.clone\(\)/);
    }
    const keep = body.match(/fn keep\([^]*?\n\}/)?.[0];
    assert.ok(keep, body);
    assert.equal(keep.match(/text\.to_owned\(\)/g)?.length, 1, keep);
    checkClient(project, "assert!(library::run());");
});

test("an ordered string read of a separate field stays borrowed and a changed source is saved", () => {
    const { project, body } = compile(`
type State = {name: string, count: int32};
function update(count: mut<int32>): int32 { count += 1; return count; }
function rename(text: mut<string>): int32 { text = "after"; return 1; }
function compare(text: string, count: int32): boolean { return text === "before" && count === 1; }
function replace(row: mut<State>): int32 { row.name = "after"; return 1; }
function disjoint(): boolean {
    let row: State = {name:"before", count:0};
    return compare(row.name, update(row.count)) && row.name === "before" && row.count === 1;
}
function changed(): boolean {
    let row: State = {name:"before", count:0};
    return compare(row.name, rename(row.name)) && row.name === "after";
}
function replaced(): boolean {
    let row: State = {name:"before", count:0};
    return compare(row.name, replace(row)) && row.name === "after";
}
export function run(): boolean { return disjoint() && changed() && replaced(); }`);
    const disjoint = body.match(/fn disjoint\([^]*?\n\}/)?.[0];
    const changed = body.match(/fn changed\([^]*?\n\}/)?.[0];
    assert.ok(disjoint && changed, body);
    assert.doesNotMatch(disjoint, /\.to_owned\(\)|\.clone\(\)/);
    assert.match(changed, /\.to_owned\(\)[^]*rename\(/);
    assert.match(body, /fn replaced\([^]*?\.to_owned\(\)[^]*?replace\(/);
    checkClient(project, "assert!(library::run());");
});

test("a generic finally runs once for each application of the same routine", () => {
    const { project, body } = compile(`
function keep<T>(value: owned<T>, count: mut<int32>): origins<T, value> {
    try { return move(value); } finally { count += 1; }
}
export function run(): boolean {
    let count: int32 = 0;
    const one = keep<string>("one", count);
    const two = keep<int32>(2, count);
    return one === "one" && two === 2 && count === 2;
}`);
    assert.equal(body.match(/fn keep\w*[<(]/g)?.length, 1, body);
    assert.match(body, /fn keep<T/);
    checkClient(project, "assert!(library::run());");
});

test("an open element end releases initialized storage through one routine", () => {
    const { project, body } = compile(`
import {allocate, put, end} from "lang:storage";
import {unsafe} from "lang:unsafe";
function discard<T>(value: owned<T>): void {
    let data = allocate<T>(1);
    unsafe(() => put(data, 0, move(value)));
    unsafe(() => end(data, 0));
}
export function run(): void {
    discard<string>("one");
    discard<int32>(2);
}`);
    assert.equal(body.match(/fn discard\w*[<(]/g)?.length, 1, body);
    assert.match(body, /fn discard<T/);
    checkClient(project, "library::run();");
});

test("a projected string stays borrowed through a loop and an interface", () => {
    const { project, body } = compile(`
interface Labels {
    label(at: uint32): borrow<string, this>;
}
class Names implements Labels {
    readonly words: string[];
    constructor(words: owned<string[]>) { this.words = move(words); }
    label(at: uint32): borrow<string, this> { return this.words[at]; }
}
function matches(names: Labels, expected: string[]): boolean {
    for (let i: uint32 = 0; i < expected.len(); i += 1) {
        const actual: borrow<string> = names.label(i);
        const word: borrow<string> = expected[i];
        if (actual !== word) { return false; }
    }
    return true;
}
export function run(): boolean {
    const names = new Names(["red", "green"]);
    return matches(names, ["red", "green"]) && !matches(names, ["red", "blue"]) && names.label(1) === "green";
}`);
    for (const name of ["matches", "label"]) {
        const fn = body.match(new RegExp("fn " + name + "\\b[^;{]*\\{[^]*?\\n\\s*\\}"))?.[0];
        assert.ok(fn, body);
        assert.doesNotMatch(fn, /\.to_owned\(\)|\.clone\(\)/);
    }
    checkClient(project, "assert!(library::run()?);");
});

test("a stored line takes the final owner and a repeated line keeps both copies", () => {
    const { project, body } = compile(`
class Lines {
    lines: string[];
    constructor() { this.lines = []; }
    add(this: mut<Lines>, value: owned<string>): void { this.lines.push(value); }
}
function store(first: owned<string>, second: owned<string>): boolean {
    let lines = new Lines();
    lines.add(first);
    lines.add(second);
    lines.add(second);
    return lines.lines[0] === "a" && lines.lines[1] === "b" && lines.lines[2] === "b";
}
export function run(): boolean { return store("a", "b"); }`);
    const add = body.match(/fn add\([^]*?\n\s*\}/)?.[0];
    const store = body.match(/fn store\([^]*?\n\}/)?.[0];
    assert.ok(add && store, body);
    assert.doesNotMatch(add, /\.to_owned\(\)|\.clone\(\)/);
    assert.doesNotMatch(store, /first\.(to_owned|clone)\(\)/);
    assert.equal(store.match(/second\.to_owned\(\)/g)?.length, 1, store);
    checkClient(project, "assert!(library::run()?);");
});

test("a dying string built on each turn moves into its own list slot", () => {
    const { project, body } = compile(`
function save(rows: mut<string[]>, value: owned<string>): void {
    rows.push(value);
}
function gather(parts: string[]): string[] {
    let result: string[] = [];
    for (let i: uint32 = 0; i < parts.len(); i += 1) {
        const part: borrow<string> = parts[i];
        const line = "prefix-" + part;
        save(result, line);
    }
    return move(result);
}
export function run(): boolean {
    const values = gather(["left", "right"]);
    return values.len() === 2 && values[0] === "prefix-left" && values[1] === "prefix-right";
}`);
    for (const name of ["gather", "save"]) {
        const fn = body.match(new RegExp("fn " + name + "\\([^]*?\\n\\}"))?.[0];
        assert.ok(fn, body);
        assert.doesNotMatch(fn, /\.to_owned\(\)|\.clone\(\)/);
    }
    checkClient(project, "assert!(library::run()?);");
});

for (const nullableFirst of [true, false]) {
    test("a recursive map value shares its end with the optional view, nullable first = " + nullableFirst, () => {
        const view = "export function view(): Value | null { return null; }";
        const { project } = compile(`
import { Map } from "common:collections";
class Leaf { text: string; constructor(text: owned<string>) { this.text = move(text); } }
class Group {
    fields: Map<string, Value>;
    constructor(fields: owned<Map<string, Value>>) { this.fields = move(fields); }
}
type Value = Leaf | Group;
${nullableFirst ? view : ""}
export function read(): uint32 {
    let map = new Map<string, Value>();
    map.set("one", new Leaf("text"));
    let parent = new Map<string, Value>();
    parent.set("group", new Group(move(map)));
    return parent.len();
}
${nullableFirst ? "" : view}
export function fallible(task: owned<Task<int32>>): void {
    let tasks = new Map<string, Task<int32>>();
    tasks.set("end", move(task));
}`);
        const text = project.files.map(file => file.text).join("\n");
        assert.equal(text.match(/impl TryRelease for Value\b/g)?.length, 1);
        const heads = [...text.matchAll(/impl<([^\n]+)> (\w+)<T, U> \{([\s\S]*?)\n\}/g)];
        for (const owner of ["Map", "Order"]) {
            const lengths = heads.filter(([, , name, body]) => name === owner && body.includes("fn len("));
            assert.equal(lengths.length, 1, owner);
            assert.doesNotMatch(lengths[0][1], /Release|EndRoute/, owner);
        }
        checkClient(project, "assert_eq!(library::read()?, 1);");
    });
}

test("a nested map releases an unwrapped foreign handle through the selected operation", () => {
    const { project } = compile(`
import { Map } from "common:collections";
import type { Instant } from "std::time";
export function read(tick: owned<Instant>): uint32 {
    let inner = new Map<string, Instant>();
    inner.set("now", move(tick));
    let outer = new Map<string, Map<string, Instant>>();
    outer.set("key", move(inner));
    const count = outer.len();
    outer.clear();
    return count;
}
export function fallible(task: owned<Task<int32>>): void {
    let tasks = new Map<string, Task<int32>>();
    tasks.set("end", move(task));
    tasks.clear();
}`);
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/struct Map<T, U>/g)?.length, 1);
    assert.match(text, /Order<String, U>: (?:[\w:]+::)?Release,/);
    assert.doesNotMatch(text, /(?:Order|Rows)<String, U>: (?:[\w:]+::)?(?:Try)?EndRoute,/);
    assert.equal(text.match(/fn clear\(&mut self\)[^{]*where\s+U: (?:[\w:]+::)?TryEndRoute,/g)?.length, 3);
    checkClient(project, "assert_eq!(library::read(std::time::Instant::now())?, 1);");
});

test("a caller supplying only native leaves retains the callee's marker on that end alone", () => {
    const { project } = compile(`
import { Map } from "common:collections";
import type { Instant } from "std::time";
function discard<V>(rows: mut<Map<string, V>>): void { rows.clear(); }
export function erased(tick: owned<Instant>): uint32 {
    let plain = new Map<string, Instant>();
    plain.set("first", move(tick));
    plain.clear();
    return plain.len();
}
export function close(one: owned<Task<int32>>, two: owned<Task<string>>): void {
    let ints = new Map<string, Task<int32>>();
    ints.set("second", move(one));
    discard<Task<int32>>(ints);
    let strings = new Map<string, Task<string>>();
    strings.set("third", move(two));
    discard<Task<string>>(strings);
}`);
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/fn discard</g)?.length, 1);
    assert.match(text, /fn discard<T: (?:[\w:]+::)?TryEndRoute>/);
    assert.doesNotMatch(text, /for<'\w+> [TU]: (?:[\w:]+::)?TryEndRoute/);
    assert.doesNotMatch(text, /(?:Try)?EndRoute for (?:[\w:]+::)?Map</);
    checkClient(project, "assert_eq!(library::erased(std::time::Instant::now())?, 0);");
});

test("a shared mutex forwards the selected cell end through a reference counted owner", () => {
    const { project } = compile(`
import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import type { Instant } from "std::time";
export function read(tick: owned<Instant | null>): int32 {
    const holder = new Rc<Mutex<Instant | null>>(new Mutex<Instant | null>(move(tick)));
    return 1;
}
export function failing(task: owned<Task<int32>>): void {
    const holder = new Rc<Mutex<Task<int32>>>(new Mutex<Task<int32>>(move(task)));
}`);
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/struct Mutex<T>/g)?.length, 1);
    assert.equal(text.match(/struct Rc<T>/g)?.length, 1);
    assert.match(text, /Self::release\(&mut self\)/);
    assert.match(text, /impl<T: (?:[\w:]+::)?TryRelease> Rc<T>/);
    assert.doesNotMatch(text, /(?:Try)?EndRoute for (?:[\w:]+::)?Mutex</);
    assert.match(text, /\btrait TryEndRoute\b/);
    assert.equal(text.match(/fn new\(value: T\)[^{]*where\s+T: (?:[\w:]+::)?TryEndRoute,/g)?.length, 2);
    assert.doesNotMatch(text, /\bEndRoute\b/);
    checkClient(project, "assert_eq!(library::read(Some(std::time::Instant::now()))?, 1);");
});

test("a joined reference counted hook forwards the witness of its mutex", () => {
    const { project } = compile(`
import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import type { Instant } from "std::time";
export function ordinary(): int32 {
    const first = new Rc<Mutex<int32>>(new Mutex<int32>(2));
    const second = new Rc<Mutex<Instant | null>>(new Mutex<Instant | null>(null));
    return 3;
}
export function retire(one: owned<Task<int32>>, two: owned<Task<string>>): void {
    const first = new Rc<Mutex<Task<int32>>>(new Mutex<Task<int32>>(move(one)));
    const second = new Rc<Mutex<Task<string>>>(new Mutex<Task<string>>(move(two)));
}`);
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/struct Rc<T>/g)?.length, 1);
    assert.equal(text.match(/struct Mutex<T>/g)?.length, 1);
    checkClient(project, "assert_eq!(library::ordinary()?, 3);");
});

test("one native body exchanges a boolean, two integer widths and a pointer", () => {
    const { project, diagnostic } = emit(`
        import { Word, init, store, load, compareExchange, exchange } from "lang:atomic";
        import { Copy, Plain, ThreadBound } from "lang:capabilities";
        import { attr, native } from "lang:attributes";
        attr(native({ category: "handle", identity: true, runtime: "pointer.Pointer", types: [{ storage: "absent", takes: "any" }] }));
        declare class Address<T extends Plain> implements Copy, ThreadBound {}
        function rotate<T extends Copy>(a:T, b:T): origins<T, a | b> {
            const word: Word<T> = init<T>(a);
            store<T, 2>(word, b);
            const next = load<T, 1>(word);
            compareExchange<T, 3, 1>(word, next, a);
            return exchange<T, 0>(word, b);
        }
        export function bit(a:boolean,b:boolean): boolean { return rotate<boolean>(a,b); }
        export function small(a:int8,b:int8): int8 { return rotate<int8>(a,b); }
        export function big(a:uint64,b:uint64): uint64 { return rotate<uint64>(a,b); }
        export function address(a:Address<int32>,b:Address<int32>): Address<int32> {
            return rotate<Address<int32>>(a,b);
        }`);
    assert.equal(diagnostic, null);
    const all = project.files.map(file => file.text).join("\n");
    assert.equal(all.match(/\bfn rotate\w*\s*</g)?.length, 1, all);
    assert.match(all, /\bfn rotate<T:\s*(?:tsonic_runtime::atomic::)?Scalar>/);
    assert.match(all, /::compare_exchange\([^;]*AcqRel,\s*(?:[\w:]*::)?Acquire/);
    assert.match(all, /::store\([^;]*Release/);
    assert.match(all, /::swap\([^;]*Relaxed/);
    assert.doesNotMatch(all, /\bFetchAdd\b/);
    checkClient(
        project,
        `
        assert!(library::bit(true, false));
        assert_eq!(library::small(-3, 7), -3);
        assert_eq!(library::big(u64::MAX, 0), u64::MAX);
        let mut x = 2i32;
        let mut y = 3i32;
        let p = core::ptr::NonNull::from(&mut x);
        let q = core::ptr::NonNull::from(&mut y);
        assert_eq!(library::address(&p, &q), p);
    `,
    );
});

test("a forwarded atomic addition requires the integer operation alone", () => {
    const { project, diagnostic } = emit(`
        import { Word, init, fetchAdd } from "lang:atomic";
        import { Copy } from "lang:capabilities";
        function bump<T extends Copy>(word:Word<T>, delta:T): origins<T, word | delta> { return fetchAdd<T,0>(word, delta); }
        function apply<T extends Copy>(word:Word<T>, delta:T): origins<T, word | delta> { return bump<T>(word, delta); }
        export function added(a:int32,b:int32):int32 {
            const word:Word<int32> = init<int32>(a);
            return apply<int32>(word,b);
        }`);
    assert.equal(diagnostic, null);
    const all = project.files.map(file => file.text).join("\n");
    for (const name of ["apply", "bump"]) {
        assert.match(all, new RegExp("fn " + name + "<T: (?:tsonic_runtime::atomic::)?FetchAdd>"));
    }
    checkClient(project, "assert_eq!(library::added(5, 6), 5);");
});

test("a plain callback borrows its only type and a storing class reuses the same referent", () => {
    const { body, project } = compile(`
        type Listener<T> = { handler: (item:T) => boolean };
        function notify<T>(listener:Listener<T>, item:T):boolean {
            return listener.handler(item);
        }
        class Bus<T> {
            items:origins<T[],items>;
            listener:origins<Listener<T>,listener>;
            constructor(items:owned<T[]>, listener:owned<Listener<T>>) {
                this.items=move(items);
                this.listener=move(listener);
            }
            notify(item:T):boolean { return this.listener.handler(item); }
        }
        function matches(item:string):boolean {return item==="read";}
        function positive(item:int32):boolean {return item>0;}
        export function run():boolean {
            const listener:Listener<string>={handler:matches};
            if (!notify<string>(listener,"read")) return false;
            const bus=new Bus<string>(["hello"],move(listener));
            const numbers:Listener<int32>={handler:positive};
            const ints=new Bus<int32>([0],move(numbers));
            return bus.notify("read") && !bus.notify("miss") && ints.notify(3) && !ints.notify(0);
        }
    `);
    const code = project.files.map(row => row.text).join("\n");
    checkReadParameters(code, [["Bus", 0]], {
        run: 0,
        notify: 1,
        "Bus::new": 0,
        "Bus::notify": 0,
        matches: 0,
        positive: 0,
    });
    assert.match(body, /fn notify<T: \?Sized>\(listener: &Listener<T>, item: &T\)/, code);
    assert.match(code, /struct Bus<T, ReadT: \?Sized>\s*\{[^}]*listener: Listener<ReadT>/, code);
    assert.equal(code.match(/\bstruct Bus\b/g)?.length, 1, code);
    assert.equal(code.match(/\bstruct Listener\b/g)?.length, 1, code);
    assert.match(body, /\|&a0\|\s+(?:\w+::)*Ok\((?:\w+::)*positive\(a0\)\)/, body);
    assert.doesNotMatch(body, /ToOwned<|Clone::clone\(|Box::new\(|\bmove \|/);
    checkClient(project, "assert!(library::run());");
});

test("the owner position selects a single read shared by two fields and the method", () => {
    const { project } = compile(`
        type Listener<T> = { handler: (item:T) => boolean };
        class Relay<K,V> {
            key:origins<K,key>;
            value:origins<V,value>;
            before:origins<Listener<V>,before>;
            after:origins<Listener<V>,after>;
            constructor(key:owned<K>,value:owned<V>,before:owned<Listener<V>>,after:owned<Listener<V>>) {
                this.key=move(key);
                this.value=move(value);
                this.before=move(before);
                this.after=move(after);
            }
            accepts(item:V):boolean {return this.before.handler(item) && this.after.handler(item);}
        }
        function matches(item:string):boolean {return item==="read";}
        function another(item:string):boolean {return item!=="miss";}
        export function run():boolean {
            const a:Listener<string>={handler:matches};
            const b:Listener<string>={handler:another};
            const relay=new Relay<string,string>("one","two",move(a),move(b));
            return relay.accepts("read") && !relay.accepts("miss");
        }
    `);
    const code = project.files.map(row => row.text).join("\n");
    checkReadParameters(code, [["Relay", 1]]);
    assert.match(code, /struct Relay<T, U, ReadU: \?Sized>\s*\{/, code);
    assert.match(code, /before: Listener<ReadU>/, code);
    assert.match(code, /after: Listener<ReadU>/, code);
    assert.match(code, /fn accepts\([^)]*item: &ReadU\)/, code);
    assert.doesNotMatch(code, /ReadT\b|fn accepts</);
    checkClient(project, "assert!(library::run());");
});

for (const textFirst of [true, false]) {
    test(`a shared callback field preserves failure and success, text first = ${textFirst}`, () => {
        const text = "const words:Listener<string>={handler:matches};";
        const number = "const numbers:Listener<int32>={handler:positive};";
        const read = 'notify<string>(words,"read")';
        const testNumber = "notify<int32>(numbers,item)";
        const { project } = compile(`
            type Listener<T>={handler:(item:T)=>boolean};
            function notify<T>(listener:Listener<T>, item:T):boolean {
                return listener.handler(item);
            }
            function matches(item:string):boolean {return item==="read";}
            function positive(item:int32):boolean {
                if (item<0) throw new Error("negative");
                return item>0;
            }
            export function run(item:int32):boolean {
                ${textFirst ? text + number : number + text}
                return ${textFirst ? read : testNumber} && ${textFirst ? testNumber : read};
            }
        `);
        const code = project.files.map(file => file.text).join("\n");
        assert.equal(code.match(/\bstruct Listener\b/g)?.length, 1, code);
        assert.equal(code.match(/\bfn notify\b/g)?.length, 1, code);
        assert.match(code, /handler: fn\(&T\) -> (?:[\w:]+::)?Result<bool/, code);
        checkClient(
            project,
            "assert!(library::run(1)?);assert!(!library::run(0)?);assert!(library::run(-1).is_err());",
        );
    });
}
