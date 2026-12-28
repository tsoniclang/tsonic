import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/host";

function check(text, expected = null) {
    const p = api.createProject(false);
    api.limitSource(p, 64, 1000000, 100000, 100);
    api.limitAnalysis(p, 256, 10000000, 5000);
    api.limitEvaluation(p, 1000000, 128, 8000000);
    api.addModule(p, "pkg", "case.ts", Buffer.from(text));
    api.addRoot(p, "pkg", "case.ts");
    const { issue, limit, diagnostics, program } = api.checkSource(p);
    const details = JSON.stringify([issue, limit, diagnostics.slice(0, 5)]);
    assert.equal(program !== null, expected === null, details);
    if (expected !== null) assert.ok(diagnostics.some(d => d.code === expected), details);
}

const bounds = `import { NonNull } from "lang:capabilities";
    function keep<T extends NonNull>(v: T): boolean { return true; }`;
const clone = `import { Clone } from "lang:capabilities";
    import { operators } from "lang:arithmetic";`;
const keys = 'import { typeid } from "lang:ast";';
const wait = `import { MustNotSuspend } from "lang:capabilities";
    import { drop } from "lang:classes";
    class C implements MustNotSuspend { @drop end(this: mut<C>): void {} }
    async function tick(): Task<void> {}`;

for (const [name, body, diagnostic] of [
    ["NonNull is forwarded and accepts a nullable field", bounds + `
        export function use<T extends NonNull>(a: T): boolean { return keep(a) && keep<{n:string|null}>({n:null}); }`],
    ["NonNull excludes an absent alternative", bounds + `
        export function use(a: string | null): boolean { return keep<string | null>(a); }`, "BOUND01"],
    ["NonNull needs evidence on an open variable", bounds + `
        export function use<T>(a: T): boolean { return keep<T>(a); }`, "BOUND01"],
    ["pending end survives a wait", wait + `
        export async function run(): Task<void> { const c = new C(); await tick(); }`, "SUSPEND03"],
    ["finished owner may precede a wait", wait + `
        export async function run(): Task<void> { { const c = new C(); } await tick(); }`],
    ["ThreadBound rules out Send", `import { ThreadBound, Send } from "lang:capabilities";
        class Local implements ThreadBound {}
        function send<T extends Send>(x: T): void {}
        export function run(): void { send<Local>(new Local()); }`, "SEND01"],
    ["typeid closes without a graph", keys + `type Alias = uint32;
        function key<T>(): uint32 { return typeid<T>(); }
        function verify(): boolean {
            if (key<Alias>() !== typeid<uint32>() || key<uint32>() === typeid<int32>()) throw new Error("type");
            return true;
        }
        export const checked = verify();`],
    ["typeid needs one type", keys + 'export function key(): uint32 { return typeid(); }', "SIG03"],
    ["structural clone and its alias", `import { clone as duplicate } from "lang:ownership";
        export function run(x: string): string { return x.clone().duplicate(); }`],
    ["clone constructs a new owner with a drop", clone + `import { drop } from "lang:classes";
        class A implements Clone { [operators.clone](this: A): A { return new A(); } @drop end(this: mut<A>): void {} }
        export function run(x: A): A { return x.clone(); }`],
    ["clone hook can replace a noncloneable field", clone + `class B {}
        export class A implements Clone { b: B; constructor() { this.b = new B(); }
            [operators.clone](this: A): A { return new A(); } }`],
    ["structural proof still checks each field", clone + `class B {}
        export class A implements Clone { b: B; constructor() { this.b = new B(); } }`, "CAP03"],
    ["scalar spelling includes supplementary characters",
        'function spell(c: char): string { return c + "-" + `${c}` + c; }' +
        'function verify(): boolean { if (spell(char("😀")) !== "😀-😀😀") throw new Error("scalar"); return true; } export const ok = verify();'],
    ["scalar equality closes on each domain", `
        function same<K extends string | boolean | int32>(a: K, b: K): boolean { return a === b && !(a !== b); }
        function verify(): boolean {
            if (!same("a", "a") || same(false, true) || !same<int32>(7, 7)) throw new Error("key");
            return true;
        }
        export const checked = verify();`]
]) test(name, () => check(body, diagnostic));
