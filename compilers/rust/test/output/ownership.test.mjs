import assert from "node:assert/strict";
import test from "node:test";
import { checkClient, emit } from "./source.mjs";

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
    checkClient(project, "assert_eq!(library::read(std::time::Instant::now())?, 1);");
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
