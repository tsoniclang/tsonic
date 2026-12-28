import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/host";
import { describe } from "../../bootstrap/statements.mjs";

function begin(source, list, extra = {}) {
    const project = api.createProject(false);
    api.limitSource(project, 32, 100000, 10000, 30);
    api.limitAnalysis(project, 128, 10000000, 1000);
    api.limitEvaluation(project, 1000000, 128, 8000000);
    for (const [name, text] of Object.entries({ "main.ts": source, ...extra })) {
        api.addModule(project, "app", name, Buffer.from(text));
        api.nameModule(project, name, name, "src/" + name);
    }
    api.addRoot(project, "app", "main.ts");
    if (list) {
        api.beginAutoImports(project, "app", "tsonic.json", 0, 100);
        list.forEach((name, i) => api.useAmbient(project, "app", name, "tsonic.json", i * 20, i * 20 + name.length));
    }
    return project;
}

function check(project, expected) {
    const result = api.checkSource(project);
    const codes = result.diagnostics.map(d => d.code);
    const details = JSON.stringify([result.issue, result.limit, result.diagnostics]);
    if (!expected) assert.ok(result.program, details);
    else {
        assert.equal(result.program, null);
        if (expected === "invalid") {
            assert.equal(result.issue?.code, "IN10", details);
            assert.equal(result.issue.field, "EXTERNAL02", details);
        } else if (expected === "refused") assert.ok(codes.length, details);
        else assert.ok(codes.includes(expected), details);
    }
}

test("language exports keep their identity through aliases, stars and namespaces", () => {
    const source = 'import { checked as bounded } from "lang:arithmetic"; import * as n from "./n"; '
        + 'export function f(x: n.Word): n.uint32 { return bounded(x + 1); }';
    const project = begin(source, [], { "n.ts": 'export * from "lang:numbers"; export { uint32 as Word } from "lang:numbers";' });
    assert.deepEqual(api.wantedModules(project).rows, []);
    check(project);
    check(begin('import { Task as Job, Promise as Wait } from "lang:basics"; export function f(x: owned<Job<string>>): Wait<string> { return move(x); }'));
    check(begin('import type { int32 as I } from "lang:numbers"; export function f(): I {return I(2);}', []), "LINK06");
    check(begin('import { Map } from "lang:missing";'), "LINK07");
    check(begin('import { Map } from "lang:text";'), "LINK03");
    check(begin('import { Indexed as Indexable } from "lang:sequences"; export function f(x: Indexable<string>): uint32 { return x.count(); }'));
    check(begin('import { reference as ref } from "lang:classes"; @ref export class C { constructor() {} }'));
    check(begin('export function f(x: Position): void {}'), "BIND02");
    check(begin('export function f(x: Position): void {}', ["lang:text"]));
    check(begin('export function f(): uint32 {return 1;}', []), "BIND02");
    check(begin('export function f(x: string[]): string[] {return [];}', []));
    check(begin('export function f(x: bfloat16): void {}'), "BIND02");
    check(begin('export function f(x: bfloat16): void {}', ["lang:defaults", "lang:numbers"]));
    check(begin('export function f(x: Unknown): void {}', ["lang:all"]));
    check(begin('export function f(): void {}', ["lang:unsafe", "lang:unsafe"]), "LINK07");
    check(begin('export function f(): void {}', ["lang:none"]), "LINK07");
    assert.ok(api.reservedLibraryReason("lang:all"));
});

test("automatic imports compete only at use and an explicit import wins", () => {
    function competing(source, library) {
        const p = begin(source, ["lang:defaults", "other"]);
        api.addModule(p, "pkg", "m", Buffer.from(library));
        api.mapModule(p, "app", "other", "pkg", "m");
        return p;
    }
    const other = "export class Map { constructor() {} }";
    const use = "export function f(x: Map<string, string>): void {}";
    check(competing("export function f(): void {}", other));
    check(competing(use, other), "LINK02");
    check(competing('import { Map } from "lang:collections"; ' + use, other));
    check(competing(use, 'export { Map } from "lang:collections";'));
    check(begin('import { Map } from "./n"; ' + use, [], { "n.ts": 'export { Map };' }), "LINK03");
});

const attrs = 'import { attr, inline, deprecated } from "lang:attributes"; ';
const controller = "export class C { constructor(x: string) {} save(this: mut<C>, x: string): void {} load(x: string): void {} }";
test("method and constructor parameter markers use the written signature", () => {
    const marker = 'deprecated("old")';
    check(begin(attrs + `attr({constructor: {x: ${marker}}, save: [inline, {x: ${marker}}], load: {x: ${marker}}});` + controller));
    check(begin('attr(inline); export function f(): void {}'), "ATTR02");
    check(begin('attr(inline); export function f(): void {}', ["lang:attributes"]));
    check(begin(attrs + "attr({save: {}});" + controller), "SYN03");
    for (const part of ['{y: inline}', '{x: {y: inline}}', '[{x: deprecated("old")}, inline]',
        '{x: inline}', '{x: deprecated("a"), x: deprecated("b")}']) {
        check(begin(attrs + `attr({save: ${part}});` + controller), "ATTR02");
    }
    check(begin(attrs + 'attr({a: {x: deprecated("old")}}); class C { a: int32; constructor() { this.a = 1; } }'), "ATTR02");
    const p = begin(attrs + 'import { Body } from "web"; attr({save: {x: Body()}});' + controller);
    api.mapModule(p, "app", "web", "lib", "web");
    describe(api, p, { instance: "lib", module: "web", native: "web", content: "1", items: [
        { id: "web.Body", name: "Body", text: "export declare function Body(): void;", facts: {markerSite: ["parameter"]} },
    ] });
    check(p);
});

function mode(source, options = {}, text = "static Create(): Mode;") {
    const p = begin(source);
    api.mapModule(p, "app", "io", "lib", "m");
    const pure = { requires: "nothing", thread: "any", reenters: false, fails: false };
    describe(api, p, { instance: "lib", module: "m", native: "io", content: "1", items: [{
        id: "mode", name: "Mode", text: "export declare class Mode implements ImplicitlyCopyable",
        facts: { category: "handle" }, members: [
            { id: "mode.create", text, facts: { ...pure, fixed: true, ...options } },
            { id: "mode.method", text: "static ordinary(): Mode;", facts: pure },
        ],
    }] });
    return p;
}

test("a reader can expose only a fixed static value of its declaring type", () => {
    const source = 'import { Mode as M } from "io"; ';
    const read = source + "export function f(): M {return M.Create;}";
    check(mode(read));
    check(mode('import * as io from "io"; export function f(): io.Mode { return io.Mode.Create; }'));
    check(mode(source + "export function f(): M {return M.ordinary();}"));
    check(mode(source + "export function f(): M {return M.ordinary;}"), "refused");
    check(mode(source + "export function f(): M {return M.Create();}"), "BODY05");
    check(mode(source + "export const c: M = M.Create;"), "refused");
    const unused = source + "export function f(x: M): void {}";
    for (const effect of [{ fails: true }, { thread: "program" }, { reenters: true }]) check(mode(unused, effect), "invalid");
    for (const signature of ["static Create(): int32;", "static Create(x: int32): Mode;", "Create(): Mode;"]) {
        check(mode(unused, {}, signature), "invalid");
    }
});

test("only an explicit native file import asks for that file", () => {
    const ordinary = begin("export function run(): int32 { return 4; }");
    api.nativeEnding(ordinary, ".rs");
    assert.deepEqual(api.wantedModules(ordinary).rows, []);
    check(ordinary);
    const p = begin('import { value } from "./main.rs"; export function run(): int32 {return value;}');
    api.nativeEnding(p, ".rs");
    assert.deepEqual(api.wantedModules(p).rows.map(r => r.specifier), ["./main.rs"]);
    api.mapModule(p, "app", "./main.rs", "native", "m");
    describe(api, p, { instance: "native", module: "m", native: "main.rs", content: "1", items: [
        { id: "val", name: "value", text: "export const value: int32 = 4;" },
    ] });
    check(p);
});

function characters(accepted, cases) {
    for (const [name, source] of Object.entries(cases)) {
        test("characters, " + name, () => check(begin(source), accepted ? undefined : "refused"));
    }
}

characters(true, {
  literal:'export function a(): char { return char("😀"); }',
  loop:'export function a(text: string): uint32 {let n:uint32=0;for (const c of text) n+=c.code;return n;}',
  compare:'export function a(c: char, d: char): boolean {return c === d || c !== d || c < d || c > d || c <= d || c >= d;}',
  label:'export function a(c: char): int32 { switch(c){case char(","):return 1; case char("😀"):return 2;default:return 0;} }',
  bytes:'export function a(c: char): uint8 {return c.code8;}',
  shorts:'export function a(c: char): uint16 {return c.code16;}',
  charWord:'export function a(): uint16 {return char("é").code16;}',
  textWord:'export function a(): uint16 {return "é".code16;}',
  oldCast:'export function a(): uint16 {return uint16("😀".code);}',
  oldPosition:'import { Position } from "lang:text"; export function a(p: Position): uint32 | null {return p.code;}',
  generic:'function same<T>(n: owned<T>): T {return move(n);} export function a(): char {return same<char>(char("界"));}',
  alone:'export function a(): string {return ",";}',
  overload:'function show(c: char): int32 { return 1; } function show(t: string): int32 { return 2; } export function a():int32 {return show(",")+show(char(","));}',
  widths:'function check(): boolean { if ("\\u007f".code8 !== 127 || "\\uffff".code16 !== 65535 || char("😀").code !== 128512) throw new Error("width"); return true;} const ok=check(); export function a():boolean{return ok;}',
  evalLoop:'function check(): boolean {let n:uint32=0;for(const c of "a😀,"){ if(c===char(",")) continue; n+=c.code; } if(n!==128609) throw new Error("sum"); return true; } const ok=check(); export function a():boolean{return ok;}',
  evalCast:'function check(): boolean {if (uint16("😀".code) !== 62976) throw new Error("cast");return true;}const ok=check(); export function a():boolean{return ok;}',
  evalLabel:'function which(c:char):int32 {switch(c){case char(","):return 1;case char("😀"):return 2;default:return 0;}} function check():boolean {if(which(char("😀"))!==2 || which(char("é"))!==0) throw new Error("label"); return true;} const ok = check(); export function a():boolean{return ok;}',
  evalOrder:'function check():boolean {if(!(char("\\uFFFF")<char("😀")) || char("😀")===char("é")) throw new Error("order"); return true;} const ok = check(); export function a():boolean{return ok;}',
  evalOverload:'function show(c:char):int32{return 1;} function show(s:string):int32{return 2;} function check():boolean {if(show(",")!==2 || show(char(","))!==1)throw new Error("choice"); return true;}const ok=check();export function a():boolean{return ok;}',
  array:'export function a():char {const x:char[]=[char("😀")];return x[0];}',
  zero:'export function a():char {const x=new char[2]();return x[0];}',
  map:'export function a(c:char):boolean {let m=new Set<char>();m.add(c); return m.has(c);}',
  evalFixed:'const x=char("😀"); export function a():char{return x;}',
  evalRange:'function check():boolean {for(const c of "😀"){try {const n=c.code16;} catch(e){return true;}}throw new Error("range");} const ok=check(); export function a():boolean{return ok;}',
  evalShort:'function u(c:char):uint16{return c.code16;} function check():boolean {if(u(char("é"))!==233)throw new Error("range");try {const n=u(char("😀"));}catch(e){return true;}throw new Error("not caught");} const ok=check(); export function a():boolean{return ok;}',
  evalByte:'function u(c:char):uint8{return c.code8;} function check():boolean {if(u(char("a"))!==97)throw new Error("range");try {const n=u(char("é"));}catch(e){return true;}throw new Error("not caught");} const ok=check(); export function a():boolean{return ok;}',
});
characters(false, {
  inferred:'export function a(): char {const c:char=",";return c;}',
  comparison:'export function a(c:char):boolean{return c===",";}',
  backwards:'export function a(c:char):boolean{return ","===c;}',
  mixed:'export function a(c:char):boolean{return c===44;}',
  math:'export function a(c:char):uint32{return c+1;}',
  coerced:'export function a(c:char):uint32{return c;}',
  cast:'export function a(c:char):uint32{return uint32(c);}',
  numeric:'export function a():char{return char(65);}',
  empty:'export function a():char{return char("");}',
  two:'export function a():char{return char("ab");}',
  combined:'export function a():char{return char("e\\u0301");}',
  nonliteral:'export function a(s:string):char{return char(s);}',
  byteOverflow:'export function a():uint8{return "é".code8;}',
  shortOverflow:'export function a():uint16{return "😀".code16;}',
  fixedByte:'export function a():uint8{return char("\\u0080").code8;}',
  fixedShort:'export function a():uint16{const c=char("😀"); return c.code16;}',
  badLabel:'export function a(c:char):int32{switch(c){case ",":return 1;default:return 0;}}',
  duplicate:'export function a(c:char):int32{switch(c){case char(","):return 1;case char("\\u002c"):return 2;default:return 0;}}',
  charParameter:'function f(c:char):char{return c;} export function a():char{return f("x");}',
  invalidBytes:'export function a():uint8{return "".code8;}',
  invalidShorts:'export function a():uint16{return "ab".code16;}',
  unknownText:'export function a(s:string):uint16{return s.code16;}',
  invalidRange:'export function a():char{return char("\\uD800");}',
  wrongKind:'export function a(c:char):boolean{return c<char("a").code;}',
  wrongLabel:'export function a(n:uint32):int32{switch(n){case char("a"):return 0;default:return 1;}}',
  oldLoop:'export function a(text:string):uint32{let n:uint32=0;for(const c of text)n+=c;return n;}',
});
