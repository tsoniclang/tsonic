import assert from "node:assert/strict";
import test from "node:test";
import { application, build, execute, runClient } from "../support/build.mjs";
import { emit } from "./source.mjs";

const source = `
interface Read { read(): int32; }
class Counter implements Read {
    value: int32;
    constructor(n: int32) { this.value = n; }
    read(): int32 { return this.value; }
    type(): int32 { return this.value; }
    into(): int32 { return this.value; }
    eq(n: int32): boolean { return this.value === n; }
    as_ref(): int32 { return this.value; }
    reset(this: mut<Counter>): void { this.add(1); }
    clone(): int32 { return this.value; }
    take(this: owned<Counter>): int32 { return this.value; }
    advance(this: owned<Counter>): int32 { this.value += 1; return this.value; }
    add(this: mut<Counter>, n: int32): void { this.value += n; }
    choose<T>(x: T): int32 { return this.value; }
    static start(): int32 { return 4; }
}
class Label {
    text: string;
    constructor(x: string) { this.text = x; }
    get(): borrow<string, this> { return this.text; }
}
function readIt(x: Read): int32 { return x.read(); }
export function main(): void {
    let c = new Counter(2);
    c.reset();
    if (c.into() !== 3) throw new Error("trait collision");
    if (!c.eq(3) || c.as_ref() !== 3) throw new Error("ordinary methods");
    c.add(Counter.start());
    if (c.read() !== 7 || readIt(c) !== 7) throw new Error("wrong receiver");
    if (c.choose<int32>(2) !== 7 || c.choose<boolean>(true) !== 7) throw new Error("wrong member");
    if (c.type() !== 7) throw new Error("keyword");
    if (c.clone() !== 7) throw new Error("clone");
    const d = new Counter(4);
    if (move(d).advance() !== 5) throw new Error("advance");
    if (move(c).take() !== 7) throw new Error("move");
    const label = new Label("ok");
    if (label.get() !== "ok") throw new Error("wrong borrow");
}`;

test("selected class methods share paths across direct and interface calls", () => {
    const { project, diagnostic } = emit(source, true);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /impl Counter \{/);
    assert.match(code, /self\.add\(1(?:i32)?\)/);
    assert.match(code, /c\.reset\(\)/);
    assert.match(code, /c\.eq\(3(?:i32)?\)/);
    assert.match(code, /c\.as_ref\(\)/);
    assert.match(code, /Counter::into\(&c\)/);
    assert.match(code, /c\.r#type\(\)/);
    assert.match(code, /label\.get\(\)/);
    assert.match(code, /fn new\(/);
    assert.match(code, /fn read\(&self\)/);
    assert.match(code, /fn add\(&mut self, /);
    assert.match(code, /fn r#type\(&self\)/);
    assert.match(code, /fn clone_2\(&self\)/);
    assert.match(code, /fn take\(self\)/);
    assert.match(code, /fn advance\(mut self\)/);
    assert.match(code, /fn get[^(]*\(&(?:'\w+ )?self\) -> &/);
    const names = [...code.matchAll(/fn (choose_(?:int32|boolean))\(/g)].map(match => match[1]);
    assert.equal(new Set(names).size, 2);
    const folder = application(project);
    const child = execute(folder, build(folder, false), []);
    assert.equal(child.status, 0, child.stderr);
});

test("a source suffix stays reserved across closed routines and a keyword keeps its spelling", () => {
    const { project, diagnostic } = emit(`
        function score<T>(x: T, n: int32): int32 { return n; }
        function score_2(): int32 { return 7; }
        function match(n: int32): int32 { return n; }
        export function run(): int32 { return match(score<int32>(0, 2) + score<boolean>(true, 3) + score_2()); }`);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    for (const name of ["score_int32", "score_2", "score_boolean", "r#match"]) {
        assert.ok(body.includes("pub fn " + name + "("), body);
        assert.equal(body.split(name + "(").length, 3, body);
        assert.ok(!body.includes("crate::main::" + name + "("), body);
    }
    assert.match(body, /fn score_2\(\) -> i32/);
});

test("generic moves preserve binder identity through forwarding and distinct closed calls", () => {
    const { project, diagnostic } = emit(`
        function pass<T>(value: owned<T>): T { return move(value); }
        function relay<T>(value: owned<T>): T { return pass<T>(move(value)); }
        function second<A, B>(x: A, y: owned<B>): B { return move(y); }
        export function run(): int32 {
            const x = relay<int32>(second<int32, int32>(1, 41));
            const b = relay<boolean>(second<boolean, boolean>(false, true));
            return b ? x + 1 : 0;
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /fn pass<T>\(value: T\) -> T/);
    assert.match(code, /fn relay<T>\(value: T\) -> T/);
    assert.match(code, /fn second<T, U>\([^:]+: T, y: U\) -> U/);
    assert.match(code, /pass::<T>\(value\)/);
    assert.match(code, /relay::<bool>/);
    assert.match(code, /relay::<i32>/);
    assert.doesNotMatch(code, /T: (?:Copy|Clone)/);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});
