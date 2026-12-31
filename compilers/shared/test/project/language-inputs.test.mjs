import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/host";
import { describe, stateFacts } from "../../bootstrap/statements.mjs";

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
    if (!expected) {
        assert.ok(result.assembly?.program, details);
    } else {
        assert.equal(result.assembly, null);
        if (expected === "invalid") {
            assert.equal(result.issue?.code, "IN10", details);
            assert.equal(result.issue.field, "EXTERNAL02", details);
        } else if (expected === "refused") {
            assert.ok(codes.length, details);
        } else {
            assert.ok(codes.includes(expected), details);
        }
    }
}

test("language exports keep their identity through aliases, stars and namespaces", () => {
    const source =
        'import { uint32 as Word } from "lang:numbers"; import * as n from "./n"; ' +
        "export function f(x: n.Word): n.uint32 { return Word(x + 1); }";
    const project = begin(source, [], {
        "n.ts": 'export * from "lang:numbers"; export { uint32 as Word } from "lang:numbers";',
    });
    assert.deepEqual(api.wantedModules(project).rows, []);
    check(project);
    check(
        begin(
            'import { Task as Job } from "lang:basics"; export function f(x: owned<Job<string>>): Task<string> { return move(x); }',
        ),
    );
    check(begin('import type { int32 as I } from "lang:numbers"; export function f(): I {return I(2);}', []), "LINK06");
    check(begin('import { Map } from "lang:missing";'), "LINK07");
    check(begin('import { checked } from "lang:arithmetic";'), "LINK03");
    check(begin('import { copy } from "lang:ownership";'), "LINK03");
    check(begin('import { Map } from "lang:collections";'), "LINK03");
    check(
        begin(
            'import { Slice as View } from "lang:collections"; export function f(x: View<string>): uint32 { return x.len(); }',
        ),
    );
    check(begin('import { reference as ref } from "lang:classes"; @ref export class C { constructor() {} }'));
    check(begin("export function f(x: Position): void {}"), "BIND02");
    check(begin("export function f(x: Position): void {}", ["lang:text"]), "LINK07");
    check(begin("export function f(): uint32 {return 1;}", []), "BIND02");
    check(begin("export function f(x: string[]): string[] {return [];}", []));
    check(begin("export function f(x: bfloat16): void {}"), "BIND02");
    check(begin("export function f(x: bfloat16): void {}", ["lang:defaults", "lang:numbers"]));
    check(begin("export function f(x: Unknown): void {}", ["lang:all"]), "BIND02");
    check(begin("export function f(): void {}", ["lang:unsafe", "lang:unsafe"]), "LINK07");
    check(begin("export function f(): void {}", ["lang:none"]), "LINK07");
    assert.ok(api.reservedLibraryReason("lang:all"));
});

test("capabilities keep declaration identity across aliases and ordinary moves need no capability", () => {
    check(
        begin(
            'import type { D } from "./caps"; class Item implements D {} export function duplicate(x: Item): Item { return x; }',
            ["lang:defaults"],
            { "caps.ts": 'export type { Copy as D } from "lang:capabilities";' },
        ),
    );
    check(begin("export function take<T>(x: owned<T>): T { return move(x); }"));
    for (const name of ["Movable", "Copyable", "ImplicitlyCopyable", "Sendable", "Shareable"]) {
        check(begin(`import type { ${name} } from "lang:capabilities"; export function run():void {}`), "LINK03");
    }
    check(
        begin(
            'import { replace as swap } from "lang:storage"; export function take(x: mut<int32>):int32 { return swap(x, 0); }',
        ),
    );
    check(begin('import { replace } from "lang:ownership";'), "LINK03");
});

test("automatic imports compete only at use and an explicit import wins", () => {
    function competing(source, library) {
        const p = begin(source, ["lang:defaults", "other"]);
        api.addModule(p, "pkg", "m", Buffer.from(library));
        api.mapModule(p, "app", "other", "pkg", "m");
        return p;
    }
    const other = "export class Slice { constructor() {} }";
    const use = "export function f(x: Slice<string>): void {}";
    check(competing("export function f(): void {}", other));
    check(competing(use, other), "LINK02");
    check(competing('import { Slice } from "lang:collections"; ' + use, other));
    check(competing(use, 'export { Slice } from "lang:collections";'));
    check(begin('import { Slice } from "./n"; ' + use, [], { "n.ts": "export { Slice };" }), "LINK03");
});

const attrs = 'import { attr, inline, deprecated } from "lang:attributes"; ';
const controller =
    "export class C { constructor(x: string) {} save(this: mut<C>, x: string): void {} load(x: string): void {} }";
test("module calls require a subject and must name the attribute directive", () => {
    check(begin("function f(): void {} f();"), "ATTR01");
    check(begin("function f(x: int32): void {} f(1); export function g(): void {}", ["lang:defaults"]), "ATTR02");
    check(begin("function f(): void {} export function g(): void { f(); }"));
});

test("method and constructor parameter markers use the written signature", () => {
    const marker = 'deprecated("old")';
    check(
        begin(
            attrs +
                `attr({constructor: {x: ${marker}}, save: [inline, {x: ${marker}}], load: {x: ${marker}}});` +
                controller,
        ),
    );
    check(begin("attr(inline); export function f(): void {}"), "ATTR02");
    check(begin("attr(inline); export function f(): void {}", ["lang:attributes"]));
    check(begin(attrs + "attr({save: {}});" + controller), "SYN03");
    for (const part of [
        "{y: inline}",
        "{x: {y: inline}}",
        '[{x: deprecated("old")}, inline]',
        "{x: inline}",
        '{x: deprecated("a"), x: deprecated("b")}',
    ]) {
        check(begin(attrs + `attr({save: ${part}});` + controller), "ATTR02");
    }
    check(
        begin(attrs + 'attr({a: {x: deprecated("old")}}); class C { a: int32; constructor() { this.a = 1; } }'),
        "ATTR02",
    );
    const p = begin(attrs + 'import { Body } from "web"; attr({save: {x: Body()}});' + controller);
    api.mapModule(p, "app", "web", "lib", "web");
    describe(api, p, {
        instance: "lib",
        module: "web",
        native: "web",
        content: "1",
        items: [
            {
                id: "web.Body",
                name: "Body",
                text: "export declare function Body(): void;",
                facts: { markerSite: ["parameter"] },
            },
        ],
    });
    check(p);
});

function mode(source, options = {}, text = "static Create(): Mode;") {
    const p = begin(source);
    api.mapModule(p, "app", "io", "lib", "m");
    const pure = { requires: "nothing", thread: "any", reenters: false, fails: false };
    describe(api, p, {
        instance: "lib",
        module: "m",
        native: "io",
        content: "1",
        items: [
            {
                id: "mode",
                name: "Mode",
                text: "export declare class Mode implements Copy",
                facts: { category: "handle" },
                members: [
                    { id: "mode.create", text, facts: { ...pure, fixed: true, ...options } },
                    { id: "mode.method", text: "static ordinary(): Mode;", facts: pure },
                ],
            },
        ],
    });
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
    for (const effect of [{ fails: true }, { thread: "program" }, { reenters: true }]) {
        check(mode(unused, effect), "invalid");
    }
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
    assert.deepEqual(
        api.wantedModules(p).rows.map(r => r.specifier),
        ["./main.rs"],
    );
    api.mapModule(p, "app", "./main.rs", "native", "m");
    describe(api, p, {
        instance: "native",
        module: "m",
        native: "main.rs",
        content: "1",
        items: [{ id: "val", name: "value", text: "export const value: int32 = 4;" }],
    });
    check(p);
});

function characters(accepted, cases) {
    for (const [name, source] of Object.entries(cases)) {
        test("characters, " + name, () => check(begin(source), accepted ? undefined : "refused"));
    }
}

characters(true, {
    numeric: "export function a():char{return char(65);}",
    literal: 'export function a(): char { return char("😀"); }',
    loop: "export function a(text: string): uint32 {let n:uint32=0;for (const c of text) n+=c.code;return n;}",
    compare:
        "export function a(c: char, d: char): boolean {return c === d || c !== d || c < d || c > d || c <= d || c >= d;}",
    label: 'export function a(c: char): int32 { switch(c){case char(","):return 1; case char("😀"):return 2;default:return 0;} }',
    bytes: "export function a(c: char): uint8 {return c.code8;}",
    shorts: "export function a(c: char): uint16 {return c.code16;}",
    charWord: 'export function a(): uint16 {return char("é").code16;}',
    narrowedCode: 'export function a(): uint16 {return uint16(char("😀").code);}',
    position:
        "class Position { c:char; constructor(c:char){this.c=c;} code():uint32|null{return this.c.code;} } export function a(p:Position):uint32|null{return p.code();}",
    positionField:
        "class Position { code: uint32; constructor(c: char) { this.code = c.code; } } export function a(p: Position): uint32 {return p.code;}",
    generic:
        'function same<T>(n: owned<T>): T {return move(n);} export function a(): char {return same<char>(char("界"));}',
    alone: 'export function a(): string {return ",";}',
    overload:
        'function show(c: char): int32 { return 1; } function show(t: string): int32 { return 2; } export function a():int32 {return show(",")+show(char(","));}',
    widths: 'function check(): boolean { if (char("\\u007f").code8 !== 127 || char("\\uffff").code16 !== 65535 || char("😀").code !== 128512) throw new Error("width"); return true;} const ok=check(); export function a():boolean{return ok;}',
    evalLoop:
        'function check(): boolean {let n:uint32=0;for(const c of "a😀,"){ if(c===char(",")) continue; n+=c.code; } if(n!==128609) throw new Error("sum"); return true; } const ok=check(); export function a():boolean{return ok;}',
    evalCast:
        'function check(): boolean {if (uint16(char("😀").code) !== 62976) throw new Error("cast");return true;}const ok=check(); export function a():boolean{return ok;}',
    evalLabel:
        'function which(c:char):int32 {switch(c){case char(","):return 1;case char("😀"):return 2;default:return 0;}} function check():boolean {if(which(char("😀"))!==2 || which(char("é"))!==0) throw new Error("label"); return true;} const ok = check(); export function a():boolean{return ok;}',
    evalOrder:
        'function check():boolean {if(!(char("\\uFFFF")<char("😀")) || char("😀")===char("é")) throw new Error("order"); return true;} const ok = check(); export function a():boolean{return ok;}',
    evalOverload:
        'function show(c:char):int32{return 1;} function show(s:string):int32{return 2;} function check():boolean {if(show(",")!==2 || show(char(","))!==1)throw new Error("choice"); return true;}const ok=check();export function a():boolean{return ok;}',
    array: 'export function a():char {const x:char[]=[char("😀")];return x[0];}',
    zero: "export function a():char {const x=new char[2]();return x[0];}",
    collection: "export function a(c:char):boolean {const letters: char[] = [c]; return letters[0] === c;}",
    evalFixed: 'const x=char("😀"); export function a():char{return x;}',
    evalRange:
        'function check():boolean {for(const c of "😀"){try {const n=c.code16;} catch(e){return true;}}throw new Error("range");} const ok=check(); export function a():boolean{return ok;}',
    evalShort:
        'function u(c:char):uint16{return c.code16;} function check():boolean {if(u(char("é"))!==233)throw new Error("range");try {const n=u(char("😀"));}catch(e){return true;}throw new Error("not caught");} const ok=check(); export function a():boolean{return ok;}',
    evalByte:
        'function u(c:char):uint8{return c.code8;} function check():boolean {if(u(char("a"))!==97)throw new Error("range");try {const n=u(char("é"));}catch(e){return true;}throw new Error("not caught");} const ok=check(); export function a():boolean{return ok;}',
});
characters(false, {
    retiredPositionProperty: "class Position {} export function a(p: Position): uint32 | null {return p.code;}",
    inferred: 'export function a(): char {const c:char=",";return c;}',
    comparison: 'export function a(c:char):boolean{return c===",";}',
    backwards: 'export function a(c:char):boolean{return ","===c;}',
    mixed: "export function a(c:char):boolean{return c===44;}",
    math: "export function a(c:char):uint32{return c+1;}",
    coerced: "export function a(c:char):uint32{return c;}",
    cast: "export function a(c:char):uint32{return uint32(c);}",
    empty: 'export function a():char{return char("");}',
    two: 'export function a():char{return char("ab");}',
    combined: 'export function a():char{return char("e\\u0301");}',
    nonliteral: "export function a(s:string):char{return char(s);}",
    byteOverflow: 'export function a():uint8{return char("é").code8;}',
    shortOverflow: 'export function a():uint16{return char("😀").code16;}',
    fixedByte: 'export function a():uint8{return char("\\u0080").code8;}',
    fixedShort: 'export function a():uint16{const c=char("😀"); return c.code16;}',
    badLabel: 'export function a(c:char):int32{switch(c){case ",":return 1;default:return 0;}}',
    duplicate:
        'export function a(c:char):int32{switch(c){case char(","):return 1;case char("\\u002c"):return 2;default:return 0;}}',
    charParameter: 'function f(c:char):char{return c;} export function a():char{return f("x");}',
    invalidBytes: 'export function a():uint8{return char("").code8;}',
    invalidShorts: 'export function a():uint16{return char("ab").code16;}',
    invalidRange: 'export function a():char{return char("\\uD800");}',
    wrongKind: 'export function a(c:char):boolean{return c<char("a").code;}',
    wrongLabel: 'export function a(n:uint32):int32{switch(n){case char("a"):return 0;default:return 1;}}',
    oldLoop: "export function a(text:string):uint32{let n:uint32=0;for(const c of text)n+=c;return n;}",
});

test("class thread claims use the imported declaration and check every legal application", () => {
    const imports =
        'import { Send as S, Sync as R } from "lang:capabilities"; import { Unsafe as Trust } from "lang:unsafe"; ';
    const claim = (source, expected) => check(begin(imports + source + " export function run(): void {}"), expected);
    claim("class Job implements S, R { count:int32; constructor(){ this.count = 7; } }");
    claim("class Local {} interface Unsafe<T> {} class Job implements Unsafe<Local> {}");
    for (const capability of ["S", "R"]) {
        const fields = "{ value:T; constructor(value:owned<T>) { this.value = move(value); } }";
        claim(`class Box<T extends ${capability}> implements ${capability} ${fields}`);
        claim(`class Box<T> implements ${capability} ${fields}`, "CAP03");
        claim(`class Box<T> implements Trust<${capability}> ${fields}
            function need<T extends ${capability}>(x:T):void {}
            function local(x:Box<() => void>):void { need<Box<() => void>>(x); }`);
        const view = "{ n:borrow<int32,x>; constructor(x:int32) { this.n=x; } }";
        claim(`class View implements ${capability} ${view}`, "CAP03");
        claim(`class View implements Trust<${capability}> ${view}`);
        claim(`class Job implements ${capability}, Trust<${capability}> {}`, "BIND01");
        claim(`class Job implements Trust<${capability}>, Trust<${capability}> {}`, "BIND01");
    }
    for (const invalid of ["Trust", "Trust<int32>", "Trust<S, R>", "Trust<Trust<S>>", "Trust<S<int32>>"]) {
        claim(`class Job implements ${invalid} {}`, "CAP01");
    }
    claim("class Job implements Trust<S>, Trust<R> {}");
    claim("function f(x: Trust<S>):void {}", "CAP01");
    claim("function f<T extends Trust<S>>(x:T):void {}", "CAP01");
});

function checkTied(source, expected) {
    const project = begin(source, ["lang:all"]);
    api.nativeEnding(project, ".rs");
    api.mapModule(project, "app", "./x.rs", "native", "m");
    describe(api, project, {
        instance: "native",
        module: "m",
        native: "x.rs",
        content: "1",
        items: [
            {
                id: "tied",
                name: "tied",
                text: "export declare function tied(): void;",
                facts: { requires: "nothing", thread: "program", fails: false },
            },
        ],
    });
    check(project, expected);
}

test("a closure contributes the ends of owned captures at construction", () => {
    const program = (inputs, body) => `import { tied } from "./x.rs";
        class K { look(): void {} @drop close(this: mut<K>): void { tied(); } }
        class A { go(${inputs}): void { ${body} } }
        function send<T extends Send>(value: T): void {}
        export function run(a: A): void { send(a); }`;
    checkTied(program("g: owned<() => void>", "const k = new K(); g = move(() => { k.look(); });"), "SEND01");
    checkTied(program("gs: mut<(() => void)[]>", "const k = new K(); gs.push(move(() => { k.look(); }));"), "SEND01");
    checkTied(program("k: K", "const g = () => { k.look(); }; g();"));
    checkTied(program("g: owned<() => void>", "g();"));
});

test("trusted claims are independent and stop exactly the promised method proof", () => {
    const checkClass = (source, expected) =>
        checkTied(`import { tied } from "./x.rs"; ${source} export function run():void {}`, expected);
    const read = "{ report(): void { tied(); } }";
    const send = "function need<T extends Send>(x:T):void {}";
    const share = "function need<T extends Sync>(x:T):void {}";
    for (const c of ["Send", "Sync"]) {
        checkClass(`class Job implements ${c} ${read}`, "SEND01");
        checkClass(`class Job<T> implements ${c} ${read}`, "SEND01");
        const trusted = `class Job implements Unsafe<${c}> ${read}`;
        const use = "function use(x:Job):void { need<Job>(x); }";
        checkClass(trusted + (c === "Send" ? send : share) + use);
        checkClass(trusted + (c === "Send" ? share : send) + use, "SEND01");
        const generic = `class Item<T> implements Unsafe<${c}> ${read}`;
        checkClass(generic + (c === "Send" ? send : share) + "function use<T>(x:Item<T>):void { need<Item<T>>(x); }");
    }
    checkClass(
        `class Job implements Unsafe<Send> { f: () => void; constructor(f:owned<() => void>){ this.f=move(f); } }
        ${share} function use(x:Job):void { need<Job>(x); }`,
        "SEND01",
    );
});

test("the task type is exported and other names use ordinary lookup", () => {
    for (const home of ["lang:basics", "lang:defaults", "lang:all"]) {
        check(begin(`import { OtherJob as Wait } from "${home}"; export function run(): void {}`), "LINK03");
        check(begin("type OtherJob<T> = T; export function run(x:OtherJob<string>):string { return x; }", [home]));
    }
    const result = api.checkSource(begin("export async function load(): Promise<string> { return 'ok'; }"));
    assert.equal(result.assembly, null);
    assert.ok(result.diagnostics.some(d => d.code === "BIND02" && d.spelling === "Promise" && !d.reason));
});

test("each conditional promise requires all of its own arguments, including nested and method demands", () => {
    const source = `import { tied } from "./x.rs";
        class Local { f:() => void; constructor(x:owned<() => void>) { this.f=move(x); } }
        class SendOnly implements Unsafe<Send> { state:Local; constructor(x:owned<Local>) { this.state=move(x); } }
        class ReadOnly implements Unsafe<Sync> { state:Local; constructor(x:owned<Local>) { this.state=move(x); } }
        class Tied { call(f:() => void):void { f(); tied(); } }
        class Box<K,V> implements Unsafe<Send, Send<K>, Sync<V>>, Unsafe<Sync, Sync<K>> {}
        class Wrap<T> implements Unsafe<Send, Send<T>> {}
        function send<T extends Send>(x:T):void {}
        function share<T extends Sync>(x:T):void {}`;
    function probe(body, expected) {
        checkTied(source + body, expected);
    }
    probe("export function local(x:Box<Local, Local>):void {}");
    probe("export function run(x:Box<SendOnly, ReadOnly>):void { send(x); }");
    probe("export function run(x:Box<ReadOnly, Local>):void { share(x); }");
    probe("export function run(x:Box<ReadOnly, ReadOnly>):void { send(x); }", "SEND01");
    probe("export function run(x:Box<SendOnly, SendOnly>):void { send(x); }", "SEND01");
    probe("export function run(x:Box<SendOnly, ReadOnly>):void { share(x); }", "SEND01");
    probe("export function run(x:Wrap<Box<SendOnly, ReadOnly>>):void { send(x); }");
    probe("export function run(x:Box<SendOnly, Tied>):void { send(x); }", "SEND01");
    probe("export function run(x:Wrap<Tied>):void { send(x); }", "SEND01");
    probe("function run<K extends Send,V extends Sync>(x:Box<K,V>):void { send(x); } export function main():void {}");
    probe("function run<K extends Send,V>(x:Box<K,V>):void { send(x); } export function main():void {}", "SEND01");
    for (const bad of ["Send<string>", "Send<T[]>", "Sync", "Clone<T>", "Send<T,T>"]) {
        probe(`class Bad<T> implements Unsafe<Send, ${bad}> {} export function main():void {}`, "CAP01");
    }
    for (const bound of ["comptime<uint32>", "typefn<1>"]) {
        probe(
            `class Bad<T extends ${bound}> implements Unsafe<Send, Send<T>> {} export function main():void {}`,
            "CAP01",
        );
    }
    probe("class Bad<T> implements Send<T> {} export function main():void {}", "SIG04");
});

test("a reserved name is refused and a character supplies its code", () => {
    check(begin("export function read():null{return undefined;}"), "SYN14");
    check(begin('export function read():uint32{return "A".code;}'), "FIELD04");
    check(begin('export function read():uint32{return char("A").code;}'));
});

const shape = `interface Shape { area():int32; }
    class Box implements Shape { area():int32{return 5;} }
    class Local implements Shape, ThreadBound { area():int32{return 6;} }
    type Mobile = Shape & Send;`;

function contract(source, expected) {
    check(begin(source, ["lang:all"]), expected);
}

test("qualified interfaces retain only the guarantees proved at delivery", () => {
    contract(`interface A {} interface B {} type X = A & B; export function f(x:X):void {}`, "KIND01");
    contract(shape + `export function make():Mobile { return new Box(); }`);
    contract(shape + `export function read(s:Mobile):int32 {return s.area();}`);
    contract(shape + `export function make():Mobile { return new Local(); }`, "SEND01");
    contract(shape + `export function erase(x:owned<Mobile>):Shape { return move(x); }`);
    contract(shape + `export function invent(x:owned<Shape>):Mobile { return move(x); }`, "BODY02");
    contract(shape + `export function both(x:owned<Shape & Sync & Send>):Shape & Send & Sync {return move(x);}`);
    contract(shape + `export function items():Mobile[] {return [new Box()];}`);
});

test("thread-bound claims conflict in either order and stop field derivation", () => {
    for (const clause of ["Send, ThreadBound", "ThreadBound, Unsafe<Sync>"]) {
        contract(`class A implements ${clause} {} export function run():void{}`, "CAP03");
    }
    contract(
        `class A implements ThreadBound {} class Box implements Send {
        a:A; constructor(){this.a=new A();} } export function run():void{}`,
        "CAP03",
    );
});

test("consuming calls take a receiver once and permit owning captures", () => {
    contract(`export function call(f:owned<once<() => int32>>):int32{return f();}`);
    contract(`export function call(f:owned<once<() => int32>>):int32{f();return f();}`, "LOCAL01");
    contract(`export function call(f:once<() => int32>):int32{return f();}`, "MOVE01");
    contract(`export function run():int32{const f:once<() => int32> = () => 3;return f();}`);
    contract(`class Value {} export function make():Value{
        const v = new Value(); const f:once<() => Value> = () => move(v); return f();}`);
    contract(`function consume(f:owned<once<() => int32>>):int32{return f();}
        export function forward(g:owned<() => int32>):int32 {return consume(move(g));}`);
    contract(`type Job = once<() => int32>;
        export function jobs(g:owned<() => int32>):Job[] {return [move(g)];}`);
    contract(`export function lift(f:owned<() => int32>):once<() => int32>{return move(f);}`);
    contract(`export function clone(f:owned<once<() => int32>>):() => int32{return move(f);}`, "BODY02");
});

test("transferable callables prove captures and cannot regain erased guarantees", () => {
    const job = "type Job = once<() => int32> & Send;";
    contract(job + `export function f():Job {const n:int32=5;return () => n;}`);
    contract(job + `function get():int32{return 3;} export function f():Job {return get;}`);
    contract(job + `export function f(x:owned<() => int32>):Job {return move(x);}`, "BODY02");
    contract(shape + job + `export function f():Job {const b=new Local();return () => b.area();}`, "SEND01");
});

test("a written signature selects the operator declaration without lending its facts to a namesake", () => {
    const facts =
        'native({ thread: "any", requires: "nothing", fails: false, reenters: false, receiver: { escapes: "no" } })';
    const source = `attr(native({ category: "owner", release: "platform" }), { "clone()": ${facts} });
        export declare class Counter implements Clone { [operators.clone](this: Counter): Counter; }`;
    contract(source);
    contract(source.replace('"clone()"', "clone"), "ATTR02");
    contract(source.replace('"clone()"', '"clone(int32)"'), "ATTR02");
    const both = source.replace("[operators.clone]", "clone(this: Counter): Counter; [operators.clone]");
    contract(both, "ATTR02");
    contract(both.replace('"clone()"', "clone"), "EXTERNAL01");
    const distinct = source.replace("[operators.clone]", "clone(this: Counter, x: int32): Counter; [operators.clone]");
    contract(distinct.replace('"clone()":', `clone: ${facts}, "clone()":`));
});

test("native evidence uses the directive, marker, member and parameter identities", () => {
    const select = `import { attr as mark, native as rules } from "lang:attributes";
        mark(rules({ category: "owner", release: "platform" }), {
            "read( uint32 )": rules({ thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
            "read(uint8[])": [rules({ thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
                { bytes: rules({ escapes: "no" }) }]
        });
        export declare class Port { read(i:uint32):uint8; read(bytes:uint8[]):uint32; }`;
    contract(select);
    contract(select.replace("read( uint32 )", "read(int32)"), "ATTR02");
    contract(select.replace('"read( uint32 )"', "read"), "ATTR02");
    contract(select.replace("bytes: rules", "wrong: rules"), "ATTR02");
    contract(select.replace("escapes:", 'escapes: "no", escapes:'), "ATTR03");
    contract(select.replace("category:", 'sendable: "yes", category:'), "ATTR03");
    contract(
        'attr(native({requires:{text:"provided"}})); export function f():void {} export function run():void {f();}',
        "UNSAFE01",
    );
    contract('attr(native({thread:"any"})); declare function f():void; export function run():void {f();}', "UNSAFE01");
    contract('attr(native({thread:"any",requires:"nothing"})); export function f():void {}', "EXTERNAL02");
    contract('attr(native({requires:"nothing"})); declare function f():void;', "EXTERNAL02");
    contract('attr(native({thread:"any",fails:1})); declare function f():void;', "ATTR03");
    contract(
        'attr(native({thread:"any",requires:"nothing"})); export declare function f(a: uint32[]):void;',
        "EXTERNAL02",
    );
});

test("a binding keeps the reader identity and checks the provider before use", () => {
    const count = `import { size as provider } from "./x.rs";
        attr(native({binds:provider, thread:"any", requires:"nothing"}));
        export declare function count():uint32;
        export function read():uint32 {return count();}`;
    function input(source, facts = {}, returns = "uint32") {
        const project = begin(source, ["lang:all"]);
        api.nativeEnding(project, ".rs");
        api.mapModule(project, "app", "./x.rs", "native", "m");
        describe(api, project, {
            instance: "native",
            module: "m",
            native: "x.rs",
            content: "1",
            items: [
                {
                    id: "native.size",
                    name: "size",
                    text: `export declare function size(): ${returns};`,
                    facts: { requires: "nothing", thread: "any", ...facts },
                },
            ],
        });
        return project;
    }
    check(input(count));
    function paired(source, arity, facts = {}) {
        const project = input(source, facts, "string");
        api.declareBinding(project, "size.shape", null, "size", "function", arity);
        return project;
    }
    const mixed = count + "export function direct():string { return provider(); }";
    check(paired(mixed, 0));
    check(paired(mixed, 1), "EXTERNAL02");
    check(paired(mixed.replace("direct():string", "direct():uint32"), 0), "refused");
    check(paired(mixed, 0, { requires: undefined }), "UNSAFE01");
    const unknown = { thread: undefined, requires: undefined };
    check(input(count, unknown), "EXTERNAL02");
    check(input(count.replace("binds:", "fails:false, binds:"), unknown), "EXTERNAL02");
    check(input(count.replace("binds:", "fails:false, binds:"), { thread: undefined }));
    const direct = `import { size as provider } from "./x.rs";
        export function read():uint32 { return provider(); }`;
    check(input(direct, unknown), "UNSAFE01");
    check(input(direct, { thread: undefined }));
    check(input(direct, { requires: undefined }), "UNSAFE01");
    const acknowledged = direct.replace("return provider()", "return unsafe(() => provider())");
    check(input(acknowledged, { requires: undefined }));
    check(input(acknowledged, unknown));
    check(input(count, { thread: "program", requires: undefined }), "EXTERNAL02");
    check(input(count, { thread: undefined, requires: { text: "Hold the lock" } }), "EXTERNAL02");
    check(input(count.replace("binds:", "reenters:false, binds:"), { ...unknown, reenters: true }), "EXTERNAL02");
    const executor = count.replace("binds:", 'executor:"caller",binds:');
    check(input(executor, { executor: "caller" }));
    check(input(executor), "EXTERNAL02");
    check(input(count, { executor: "caller" }), "EXTERNAL02");
    check(input(count, {}, "int32"), "EXTERNAL02");
    check(input(count, { thread: "program" }), "EXTERNAL02");
    check(input(count.replace("binds:", "fails:false, binds:"), { fails: true }), "EXTERNAL02");
    check(input(count.replace("binds:", 'runtime:"failure.host", binds:')), "EXTERNAL02");
    check(input(count.replace("binds:provider", 'binds:"provider"')), "ATTR03");
    contract(
        'function local():void {} attr(native({binds:local, thread:"any",requires:"nothing"})); declare function other():void;',
        "EXTERNAL02",
    );
});

test("a direct SDK member with no stated premise needs unsafe and still checks its slice", () => {
    function receive(call, facts, mode = "mut<Slice<uint8>>") {
        const project = begin(
            `import { Socket } from "./net.cs";
             export function read(s: Socket, data: ${mode}): int32 { return ${call}; }`,
            ["lang:all"],
        );
        api.nativeEnding(project, ".cs");
        api.mapModule(project, "app", "./net.cs", "native", "sockets");
        describe(api, project, {
            instance: "native",
            module: "sockets",
            native: "net.cs",
            content: "1",
            items: [
                {
                    id: "socket",
                    name: "Socket",
                    text: "export declare class Socket implements Copy",
                    facts: { category: "handle" },
                    members: [
                        {
                            id: "socket.receive",
                            text: "Receive(data: mut<Slice<uint8>>, flags: int32): int32;",
                            facts: { thread: "any", inputs: [{ escapes: "no" }, {}], ...facts },
                        },
                    ],
                },
            ],
        });
        return project;
    }
    const call = "s.Receive(data, 0)";
    const checked = `unsafe(() => ${call})`;
    check(receive(call), "UNSAFE01");
    check(receive(checked));
    check(receive(call, { requires: "nothing" }));
    check(receive(checked, { thread: undefined }));
    check(receive(call, { thread: undefined }), "UNSAFE01");
    check(receive(checked, { inputs: [] }), "invalid");
    check(receive(checked, {}, "Slice<uint8>"), "ACCESS01");
});

test("raw reader evidence is distinct from absence, unknown facts and an exact condition", () => {
    function example(reader, authored, call = "") {
        const binding =
            authored === null
                ? ""
                : `attr(native({binds:provider, thread:"any"${authored}}));
            export declare function count():uint32;`;
        const project = begin(`import { size as provider } from "./x.rs"; ${binding} ${call}`, ["lang:all"]);
        api.nativeEnding(project, ".rs");
        api.mapModule(project, "app", "./x.rs", "native", "m");
        describe(api, project, {
            instance: "native",
            module: "m",
            native: "x.rs",
            content: "1",
            items: [
                {
                    id: "size",
                    name: "size",
                    text: "export declare function size():uint32;",
                    facts: { thread: "any", requires: reader },
                },
            ],
        });
        return project;
    }
    const text = ',requires:{text:"Hold the lock"}';
    const nothing = ',requires:"nothing"';
    const use = "export function run():uint32 { return count(); }";
    check(example("nothing", nothing, use));
    check(example("nothing", text, use), "UNSAFE01");
    check(example("required", text));
    check(example("required", text, use), "UNSAFE01");
    check(example("required", null, use.replace("count()", "provider()")), "UNSAFE01");
    for (const missing of ["", nothing, ',requires:{text:""}', ',requires:{text:"   "}', ',requires:{text:"　"}']) {
        check(example("required", missing), "EXTERNAL02");
    }
    check(example(undefined, nothing), "EXTERNAL02");
    check(example(undefined, "", use), "UNSAFE01");
    check(example({ text: "Hold the lock" }, text));
    check(example({ text: "Hold the lock" }, text.replace("lock", "key")), "EXTERNAL02");
    check(example({ text: "Hold the lock" }, ""), "EXTERNAL02");
    assert.equal(api.checkSource(example({ text: "  " }, text)).issue?.code, "IN10");
});

test("only the matching input can discharge reader evidence, even in an unused binding", () => {
    function example(input, reader) {
        const project = begin(
            `import { consume as provider } from "./x.rs";
            attr(native({binds:provider,thread:"any",requires:"nothing"}),{${input}:native({requires:{text:"in range"}})});
            export declare function put(a:int32,b:int32):void;`,
            ["lang:all"],
        );
        api.nativeEnding(project, ".rs");
        api.mapModule(project, "app", "./x.rs", "native", "m");
        describe(api, project, {
            instance: "native",
            module: "m",
            native: "x.rs",
            content: "1",
            items: [
                {
                    id: "consume",
                    name: "consume",
                    text: "export declare function consume(a:int32,b:int32):void;",
                    facts: { thread: "any", requires: "nothing", inputs: [{}, { requires: reader }] },
                },
            ],
        });
        return project;
    }
    check(example("b", "required"));
    check(example("a", "required"), "EXTERNAL02");
    check(example("b", { text: "in range" }));
    check(example("b", { text: "aligned" }), "EXTERNAL02");
    check(example("b", "minimum"), "EXTERNAL02");
});

test("a free declaration may select a public static native provider", () => {
    function imported(selection, head = "static") {
        const p = begin(
            `import { Host as Lib } from "./x.cs";
            attr(native({binds:${selection},thread:"any",requires:"nothing"}));
            export declare function read():uint32;`,
            ["lang:all"],
        );
        api.nativeEnding(p, ".cs");
        api.mapModule(p, "app", "./x.cs", "native", "m");
        describe(api, p, {
            instance: "native",
            module: "m",
            native: "x.cs",
            content: "1",
            items: [
                {
                    id: "host",
                    name: "Host",
                    text: "export declare class Host implements Copy",
                    facts: { category: "handle" },
                    members: [
                        {
                            id: "host.size",
                            text: `${head} size(): uint32;`.trim(),
                            facts: { thread: "any", requires: "nothing" },
                        },
                    ],
                },
            ],
        });
        return p;
    }
    check(imported("Lib.size"));
    check(imported("Lib.wrong"), "EXTERNAL02");
    check(imported("Lib.size", ""), "EXTERNAL02");
    check(imported("Lib.other.size"), "ATTR03");
});

test("storage describes hidden class arguments only", () => {
    const source = `attr(native({category:"owner",release:"platform",types:[{takes:"any",storage:"pending"}]}));
        export declare class Box<T> {}`;
    for (const mode of ["stored", "pending", "exposed", "absent"]) {
        contract(source.replace("pending", mode));
    }
    contract(source.replace("pending", "unknown"), "ATTR03");
    contract(source.replace("Box<T> {}", "Box<T> { private value:T; }"), "EXTERNAL02");
    contract(source.replace("Box<T>", "Box<N extends comptime<uint32>>"), "EXTERNAL02");
    contract(
        `attr(native({thread:"any",requires:"nothing",types:[{storage:"stored"}]}));
        export declare function run<T>():void;`,
        "EXTERNAL02",
    );
});

test("a generated worker refusal names the registration, transfer and thread-bound call", () => {
    for (const thread of ["program", "any"]) {
        const driver = `import { attr, native } from "lang:attributes";
attr(native({ thread: "${thread}", requires: "nothing", fails: false, reenters: false }));
declare function tied(): void;
export function work(job: owned<once<() => void>>): void {
    /* 🦀 */ tied();
    job();
}
export function drive(job: owned<once<() => void>>): void {}
export function drive(job: owned<once<() => Task<void>>>): void {}`;
        const p = begin("export function main(): void {}", ["lang:all"], { "launch.ts": driver });
        api.addDriver(p, "launch", "app", "launch.ts", "drive");
        api.addDriver(p, "worker", "app", "launch.ts", "work");
        const result = api.checkSource(p);
        const issue = result.issue;
        const details = JSON.stringify([issue, result.diagnostics, result.limit]);
        if (thread === "any") {
            assert.ok(result.assembly?.program, details);
            continue;
        }
        assert.equal(result.assembly, null);
        assert.deepEqual(result.diagnostics, []);
        assert.deepEqual([issue?.code, issue?.field, issue?.module], ["IN10", "SEND01", "launch.ts"], details);
        assert.equal(issue.site.site.path, "<generated driver>");
        assert.match(issue.site.value, /work\(move\(job\)\)/);
        const related = issue.related;
        assert.equal(related.site.path, "src/launch.ts");
        assert.equal(related.site.line, 4);
        assert.equal(related.site.column, "    /* 🦀 */ ".length);
        assert.equal(related.value, "tied()");
        assert.equal(driver.slice(related.site.start, related.site.end), related.value);
    }
});

test("a reader cannot assign conflicting storage to one type position", () => {
    for (const repeated of ["pending", "exposed", "absent"]) {
        const project = begin('import { Box } from "n"; export function f(b:Box<int32>):void {}', ["lang:all"]);
        api.mapModule(project, "app", "n", "lib", "n");
        api.describeModule(project, "lib", "n", "n", "1");
        api.declareType(project, "box", "Box", "Box", "export declare class Box<T>");
        api.stateFact(project, "box", "whole", 0, "category", "owner");
        api.stateFact(project, "box", "whole", 0, "release", "platform");
        api.stateFact(project, "box", "type", 0, "storage", "pending");
        api.stateFact(project, "box", "type", 0, "storage", repeated);
        const issue = api.checkSource(project).issue;
        assert.deepEqual([issue?.code, issue?.field, issue?.item], ["IN10", "EXTERNAL02", "box"]);
        assert.equal(issue.site.site.instance, "lib");
        assert.equal(issue.site.site.module, "n");
        assert.ok(issue.site.site.line !== null);
        assert.ok(issue.site.value.length > 0);
    }
});

test("a callback can be entered with the receiver or a fresh executor", () => {
    const text = `attr(native({thread:"any",requires:"nothing",fails:true,reenters:false}),
        {job:native({executor:"fresh",keeps:true,calls:["later","foreign"],accepts:"native"})});
        export declare function submit(job:owned<once<()=>void> & Send>):void;`;
    contract(text);
    contract(text.replace(" & Send", ""), "EXTERNAL02");
    contract(text.replace("()=>void", "()=>int32"), "EXTERNAL02");
    contract(text.replace("fresh", "receiver"), "EXTERNAL02");
});

test("fresh and receiver bounds are checked before any call", () => {
    const source = `attr(native({category:"owner", release:"platform"}), {
        spawn:[native({thread:"any", requires:"nothing", receiver:{escapes:"no"}}),{job:native({region:"receiver"})}]
    });
    export declare class Group {spawn(job:owned<()=>void>):void;}
    attr(native({thread:"any", requires:"nothing"}),{body:native({region:"fresh"})});
    export declare function scope(body:(s:Group)=>void):void;`;
    contract(source);
    contract(source.replace("owned<()=>void>", "()=>void"), "EXTERNAL02");
    contract(source.replace("s:Group", "s:owned<Group>"), "EXTERNAL02");
    contract(source.replace('region:"fresh"', 'region:"fresh", keeps:true'), "EXTERNAL02");
    contract(source.replace('region:"receiver"', 'region:"unknown"'), "ATTR03");
});

test("a failed thread proof points to the type of the matching overload", () => {
    const process = "function slot<T extends Send & Sync>(at:Process, make:owned<()=>T>):void {}";
    const thread = "function slot<T>(at:Thread, make:owned<()=>T>):void {}";
    const source = "class Process {} class Thread {} class Local implements ThreadBound {} class Free {} ";
    for (const definitions of [
        [thread, process],
        [process, thread],
    ]) {
        const prefix = source + definitions.join("\n") + " export function use():void {";
        const probe = body => begin(prefix + body + "}", ["lang:all"]);
        for (const [call, at] of [
            ["slot<Local>(new Process(),()=>new Local());", "Local"],
            ["slot(new Process(),()=>new Local());", "()=>new Local()"],
        ]) {
            const result = api.checkSource(probe(call));
            assert.equal(result.assembly, null);
            assert.deepEqual(
                result.diagnostics.map(row => row.code),
                ["SEND01"],
            );
            const { site, related } = result.diagnostics[0];
            assert.equal((prefix + call).slice(site.start, site.end), at);
            assert.deepEqual([related[0].start, related[0].end], [prefix.indexOf("Send"), prefix.indexOf("Send") + 4]);
        }
        check(probe("slot<Local>(new Thread(),()=>new Local());"));
        check(probe("slot<Free>(new Process(),()=>new Free());"));
    }
    check(
        begin("function take<T extends Plain>():void {} export function run():void {take<string>();}", ["lang:all"]),
        "BOUND01",
    );
});

test("binds follows a public class through an alias even when its reader uses a private spelling", () => {
    function input(arity) {
        const project = begin(
            `import { Box as provider } from "./box.cs";
            attr(native({binds:provider, category:"handle", identity:true}), {
                constructor:native({thread:"any", requires:"nothing"})
            });
            export declare class Holder implements Copy { constructor(value:owned<string>); }`,
            ["lang:all"],
        );
        api.nativeEnding(project, ".cs");
        api.mapModule(project, "app", "./box.cs", "native", "m");
        api.describeModule(project, "native", "m", "box.cs", "1");
        api.declareType(project, "box", "Box", "Box", "export declare class LocalBox implements Copy");
        api.stateFact(project, "box", "whole", 0, "category", "handle");
        api.stateFact(project, "box", "whole", 0, "identity", "yes");
        api.declareMember(project, "init", "constructor", "constructor(value:string);");
        stateFacts(api, project, "init", { thread: "any", requires: "nothing" });
        api.declareBinding(project, "box.shape", null, "Box", "class", 0);
        api.declareBinding(project, "init.shape", "Box", "constructor", "constructor", arity);
        return project;
    }
    check(input(1));
    check(input(2), "EXTERNAL02");
});

test("a native shape belongs solely to an authored binding", () => {
    const facts = 'thread:"any", requires:"nothing", fails:false, reenters:false';
    const callable = `attr(native({binds:host, ${facts}}));
        export declare function count(n:uint32):uint32;
        export function read():uint32 {return count(2);}`;
    const owner = `attr(native({binds:host, category:"handle", identity:true}), {
        constructor:native({${facts}}), read:native({${facts}}), make:native({${facts}})
    }); export declare class Port implements Copy { constructor(i:uint32); read():uint32; static make(i:uint32):uint32; }`;
    const fn = ["fn", null, "provider", "function", 1];
    const cls = ["port", null, "provider", "class", 0];
    const ctor = ["init", "provider", "constructor", "constructor", 1];
    const method = ["read", "provider", "read", "method", 0];
    const factory = ["make", "provider", "make", "static", 1];
    function input(text, ...bindings) {
        const project = begin(`import { provider as host } from "./x.js"; ${text}`, ["lang:all"]);
        api.nativeEnding(project, ".js");
        api.mapModule(project, "app", "./x.js", "native", "m");
        api.describeModule(project, "native", "m", "x.js", "1");
        for (const binding of bindings) {
            api.declareBinding(project, ...binding);
        }
        return project;
    }
    const buffer = `attr(native({binds:host, category:"handle", device:true, encoded:true,
        types:[{takes:"any",storage:"stored"}]}));
        export declare class NativeBuffer<T extends Plain> implements Copy, ThreadBound {}`;
    check(input(buffer, cls));
    check(input(buffer.replace("device:true,", ""), cls), "EXTERNAL02");
    check(input(buffer, fn), "EXTERNAL02");
    check(input(callable.replace("binds:host", "binds:host, device:true"), fn));
    check(input(callable.replace("binds:host", "binds:host, encoded:true"), fn), "EXTERNAL02");
    check(input(callable, fn));
    const empty = fn.with(0, "zero").with(4, 0);
    check(input(callable, empty, fn));
    check(input(callable, fn, empty));
    check(input(callable, empty, fn.with(4, 2)), "EXTERNAL02");
    const caller = callable.replace("binds:host", 'binds:host, executor:"caller"');
    check(input(caller, fn), "EXTERNAL02");
    check(input(caller, fn.with(4, 2)));
    check(input(callable, cls), "EXTERNAL02");
    check(input(callable, fn.with(4, 2)), "EXTERNAL02");
    const omitted = input(callable, fn);
    api.omitItem(omitted, "lost", null, "provider", null, "the input needs a name");
    check(omitted);
    const use = "export function f():uint32 {return host(2);}";
    for (const reason of [null, "the input needs a name"]) {
        const project = input(use, fn);
        if (reason !== null) {
            api.omitItem(project, "lost", null, "provider", null, reason);
        }
        const { diagnostics } = api.checkSource(project);
        assert.deepEqual(
            diagnostics.map(d => d.code),
            ["LINK10"],
        );
        assert.equal(diagnostics[0].reason, reason ?? "the export has no form in Tsonic");
        assert.equal(diagnostics[0].spelling, "provider");
    }
    const rowsDiagnostics = api.checkSource(input(callable.replace("binds:host", "binds:host.rows"), cls)).diagnostics;
    const external = rowsDiagnostics.find(d => d.code === "EXTERNAL02");
    assert.ok(external);
    assert.ok(external.reason.includes("host.rows"));
    check(input("export function f(x:host):void {}", cls), "refused");
    check(input(owner, cls, ctor, method, factory));
    check(input(owner, cls, ctor.with(0, "default").with(4, 0), ctor, method, factory));
    check(input(owner, cls, ctor, method.with(0, "more").with(4, 1), method, factory));
    check(input(owner, cls, ctor, method, factory.with(0, "other").with(4, 2), factory));
    check(input(owner, fn), "EXTERNAL02");
    check(input(owner, cls, ctor, factory), "EXTERNAL02");
    check(input(owner, cls, ctor.with(4, 0), method, factory), "EXTERNAL02");
    check(input(owner, cls, ctor, method, factory.with(3, "method")), "EXTERNAL02");
    check(input(callable.replace("binds:host", "binds:host.make"), cls, factory));
    for (const bad of [fn.with(2, "different"), fn.with(0, "different"), method, fn.with(3, "unknown")]) {
        const result = api.checkSource(input(callable, fn, bad));
        assert.equal(result.assembly, null);
        assert.equal(result.issue?.code, "IN10");
        assert.equal(result.issue.field, "native binding");
    }
});

test("a described type uses its public spelling for imports and its own identifier in the head", () => {
    function input(name, local, request) {
        const project = begin(
            `import { ${request} as ProviderApi } from "foreign";
            export function keep(x: ProviderApi): void {}`,
            ["lang:all"],
        );
        api.mapModule(project, "app", "foreign", "sys", "foreign");
        describe(api, project, {
            instance: "sys",
            module: "foreign",
            native: "provider",
            content: "1",
            items: [
                {
                    id: "T",
                    name,
                    native: "Native.Type",
                    text: "export declare class " + local,
                    members: [],
                    facts: { category: "owner", release: "platform" },
                },
            ],
        });
        return project;
    }
    for (const name of ["class", "type", "meter"]) {
        check(input(name, "LocalType", name));
        check(input(name, "LocalType", "LocalType"), "refused");
    }
});
