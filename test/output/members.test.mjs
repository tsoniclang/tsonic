import assert from "node:assert/strict";
import test from "node:test";
import { application, build, execute } from "../support/build.mjs";
import { emit } from "./source.mjs";

const source = `
interface Read { read(): int32; }
class Counter implements Read {
    value: int32;
    constructor(n: int32) { this.value = n; }
    read(): int32 { return this.value; }
    type(): int32 { return this.value; }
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
    let c = new Counter(3);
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
    const code = project.files.find(file => file.path.endsWith("/m0.rs")).text;
    assert.match(code, /impl crate::tsonic_types::T\d+ \{/);
    assert.match(code, /fn new\(/);
    assert.match(code, /fn read\(&self\)/);
    assert.match(code, /fn add\(&mut self, /);
    assert.match(code, /fn r#type\(&self\)/);
    assert.match(code, /fn ts0_member_f\d+_clone\(&self\)/);
    assert.match(code, /fn take\(self\)/);
    assert.match(code, /fn advance\(mut self\)/);
    assert.match(code, /fn get\(mut \w+: \*const crate::tsonic_types::T\d+\) -> \*const/);
    const names = [...code.matchAll(/fn (ts0_member_f\d+_choose)\(/g)].map(match => match[1]);
    assert.equal(new Set(names).size, 2);
    const folder = application(project);
    const child = execute(folder, build(folder, false), []);
    assert.equal(child.status, 0, child.stderr);
});
