import { test } from "node:test";
import assert from "node:assert/strict";
import { programs, types } from "../../cases/generated/inputs.mjs";
import { compileClient } from "../../../bootstrap/client.mjs";

test("Ticket places the test at Choose and keeps the request in its own frame", async () => {
    const api = await compileClient("test/verify/random/placement.tsonic.ts");
    for (const failure of [false, true]) {
        assert.equal(api.ticketPrefixes(failure), true);
        assert.equal(api.placedTicket(failure), true);
    }
});

const source = () =>
    compileClient("src/index.ts", {
        roots: ["test/verify/random/placement.tsonic.ts", "test/program/growth.tsonic.ts"],
    });
let client;

async function runner(whole = false) {
    const api = await (client ??= source());
    return function trace(text, inspect = api.constructionTrace) {
        const project = api.createProject(false);
        api.limitSource(project, 10, 10000, 10000, 100);
        api.limitAnalysis(project, 512, 500000000, 100000);
        api.limitEvaluation(project, 10000000, 256, 33554432);
        api.beginAutoImports(project, "app", "tsonic.json", 0, 100);
        api.useAmbient(project, "app", "lang:all", "tsonic.json", 0, 8);
        api.addModule(project, "app", "entry", Buffer.from(text));
        api.nameModule(project, "entry.ts", "entry.ts", "entry.ts");
        api.addRoot(project, "app", "entry");
        const result = api.checkSource(project);
        if (result.diagnostics.length) {
            throw Error(result.diagnostics.map(d => d.code + "@" + d.site.start).join(","));
        }
        assert.ok(result.assembly, JSON.stringify(result.issue ?? result.limit));
        return inspect(whole ? result.assembly : result.assembly.program);
    };
}

test("replacement occupancy is exact across branches, loop visits, moves and a failed old end", async () => {
    const trace = await runner();
    const { stores } = await client;
    const owner = "class Box { constructor() {} @drop close(this: mut<Box>): void {} } ";
    const failures = [];
    for (const [text, expected] of [
        ['export function f():void { let x = "a"; x = "b"; }', "FO"],
        // The old value exists only on the taken branch or after the first loop visit.
        ['export function f(b:boolean):void { let x:string; if (b) x = "a"; x = "b"; }', "FC"],
        ["export function f(b:boolean):void { let x:int32; while (b) x = 1; }", "C"],
        [owner + "export function f():void { let x = new Box(); let prior = move(x); x = new Box(); }", "FF"],
        [
            "type F = () => void; export function f(a:owned<F>,b:owned<F>,c:owned<F>):void {" +
                " let x = move(a); try { x = move(b); } catch { x = move(c); } }",
            "FOO",
        ],
    ]) {
        try {
            const actual = trace(text, stores);
            if (actual !== expected) {
                failures.push({ text, expected, actual });
            }
        } catch (error) {
            failures.push({ text, error: String(error) });
        }
    }
    assert.deepEqual(failures, []);
});

test("only a supplying read of an unchanged destination can give storage at Replace", async () => {
    const trace = await runner();
    const cases = [
        ['export function f(v:string):string { let x = v; x = x + "!"; return x; }', "[join:copy copy+ ]"],
        ['export function f(v:string):string { let x = v; x += "!"; return x; }', "[join:copy copy+ ]"],
        ['export function f(v:string,y:string):string { let x = v; x = y + "!"; return x; }', "[join:copy copy ]"],
        [
            'export function f(v:string,b:boolean):string { let x = v; x = x + (b ? "a" : "b"); return x; }',
            "[join:copy copy+ ]",
        ],
        [
            'export function f(v:string,b:boolean):string { let x = v; x = (b ? x : x) + "!"; return x; }',
            "[join:choose choose:yes:no write:copy write:copy copy+ copy+ ]",
        ],
        [
            'function stop(): never { throw new Error("x"); } ' +
                'export function f(v:string,b:boolean):string { let x=v; x=(b ? x : stop())+"!"; return x; }',
            "[join:choose choose:yes write:copy copy+ ]",
        ],
        [
            'function stop(): never { throw new Error("x"); } ' +
                'export function f(v:string,b:boolean):string { let x=v; x=(b ? stop() : x)+"!"; return x; }',
            "[join:choose choose:no write:copy copy+ ]",
        ],
        [
            'export function f(v:string):string { let x=v; x=(true ? x : v)+"!"; return x; }',
            "[join:choose choose:yes write:copy copy+ ]",
        ],
        [
            'export function f(v:string):string { let x=v; x=(false ? v : x)+"!"; return x; }',
            "[join:choose choose:no write:copy copy+ ]",
        ],
        [
            "export function f():int32[] { let x:int32[] = []; x = [...x, 1]; return move(x); }",
            "[push:append append+:build:borrow build borrow ] whole x",
        ],
        [
            'function value(b:boolean): string { if (b) throw new Error("end"); return "!"; } ' +
                'export function f(b:boolean):string { let x="start"; try { x=x+value(b); } catch { return x; } return x; }',
            "[join:copy copy+ ]",
        ],
        [
            'function width(s:string): boolean { return s === ""; } ' +
                'export function f():string { let x="start"; x=x+(width(x) ? "!" : ""); return x; }',
            "[join:copy copy+ ]",
        ],
        [
            'async function tail(): Task<string> { return "!"; } ' +
                'export async function f():Task<string> { let x="start"; x = x + await tail(); return x; }',
            "[join:copy copy+ ]",
        ],
        [
            'export function f(v:string):string|null { let x:string|null = v; if (x !== null) x = x + "!"; return x; }',
            "[widen:join join:copy copy+ ]",
        ],
        [
            'function tail(): string { return "!"; } export function f(v:string):string { let x=v; x=x+tail(); return x; }',
            "[join:copy copy+ ]",
        ],
        [
            'function change(p:mut<string>): string { p=""; return "!"; } export function f(v:string):string { let x=v; x=x+change(x); return x; }',
            "[join:copy copy ]",
        ],
        ['export function f(x:mut<string>):void { x = x + "!"; }', "[join:copy copy+ ]"],
        ['export function f(x:mut<{ a:string, b:string }>):void { x.a = x.b + "!"; }', "[join:copy copy ]"],
        ['export function f(x:mut<{ a:string, b:string }>):void { x.a = x.a + "!"; }', "[join:copy copy+ ]"],
        [
            'export function f(v:string,b:boolean):string { let x=v; while (b) { x=x+"!"; } return x; }',
            "[join:copy copy+ ]",
        ],
        [
            "export function f():int32[] { let x:int32[] = []; let y:int32[] = []; x = [...y, 1]; return move(x); }",
            "[push:append append:build:borrow build borrow ] whole y",
        ],
    ];
    const failures = [];
    for (const [text, expected] of cases) {
        try {
            const actual = trace(text);
            if (actual !== expected) {
                failures.push({ text, expected, actual });
            }
        } catch (error) {
            failures.push({ text, error: String(error) });
        }
    }
    assert.deepEqual(failures, []);
});

test("a later part from the destination blocks just its own prefix, a finished observation does not", async () => {
    const trace = await runner();
    const both = "[join:copy copy ][join:copy copy ][choose:yes:no write:join write:join join:copy join:copy ";
    const text = statement => trace('export function f(b:boolean):string { let s="x"; ' + statement + "; return s; }");
    const checks = [
        ["s=s+s", "[join:copy copy ]"],
        ["s+=s", "[join:copy copy ]"],
        ['s=s+(b?s:"!")', "[join:copy copy ]"],
        ['s=b?s+"!":s+s', both + "copy+ copy ]"],
        ['s=b?s+s:s+"!"', both + "copy copy+ ]"],
        ['s=b?s+"!":s+"?"', both + "copy+ copy+ ]"],
        ['s=s+"x"+"y"', "[join:copy copy+ ]"],
        ["s=`${s}.`", "[join:copy copy+ ]"],
        ['s=s+(s===""?"":", ")+"item"', "[join:copy copy+ ]"],
    ];
    for (const [statement, expected] of checks) {
        assert.equal(text(statement), expected, statement);
    }
    const pair = body => trace("export function f(x:mut<{s:string,t:string}>):void { " + body + "; }");
    assert.equal(pair("x.s+=x.s"), "[join:copy copy ]");
    assert.equal(pair("x.s+=x.t"), "[join:copy copy+ ]");
    const read = "function read(v:string):string { return v; }";
    assert.equal(trace(read + 'export function f():void { let s=""; s=s+read(s); }'), "[join:copy copy+ ]");
});

test("a later spread can read the same list, including through a slice", async () => {
    const trace = await runner();
    const { partCount } = await client;
    const list = (statement, inspect) =>
        trace("export function f():void { let xs:int32[]=[1]; " + statement + "; }", inspect);
    // A written slice needs a range even when its storage cannot be reused.
    assert.equal(list("xs=[...xs.slice(1),1]", partCount), 1);
    assert.equal(list("xs=[...xs,...xs.slice(1)]", partCount), 1);
    assert.equal(list("xs=[...xs,...xs]", partCount), 0);
    const end = ":build:borrow build borrow ]";
    assert.equal(list("xs=[...xs,...xs]"), "[append:append append" + end + " whole xs whole xs");
    assert.equal(list("xs=[...xs,...xs.slice(1)]"), "[append:append append" + end + " whole xs slice xs");
    assert.equal(
        list("xs=[...xs,1,...xs,2]"),
        "[push:append append:push push:append append" + end + " whole xs whole xs",
    );
    assert.equal(list("let ys:int32[]=[2]; xs=[...xs,...ys]"), "[append:append append+" + end + " whole xs whole ys");
    assert.equal(
        list("let a:int32[]|null=[1]; if(a!==null) a=[...a,2]"),
        "[widen:push push:append append+" + end + " whole a",
    );
    const next = "function next(v:int32[]):int32 { return v[0]; }";
    assert.equal(
        trace(next + "export function f():void { let xs:int32[]=[1]; xs=[...xs,next(xs)]; }"),
        "[push:append append+" + end + " whole xs",
    );
});

test("only the verified leading spread or first text part names its selected store, including nested arms", async () => {
    const trace = await runner();
    const api = await client;
    const prefix =
        "function next():int32 { return 3; } export function f(a:boolean,b:boolean):void { let xs:int32[]=[1]; let ys:int32[]=[2]; ";
    const list = rhs => prefix + "xs=" + rhs + "; }";
    const cases = [
        ["[...xs,next()]", "+"],
        ["[...xs,...ys]", "+-"],
        ["[...xs,...xs]", "--"],
        ["[1,...xs]", "-"],
        ["a ? [...xs,1] : [...ys,2]", "+-"],
        ["a ? [...ys,1] : b ? [...xs,2] : [...ys,3]", "-+-"],
        ["a ? [...xs,1] : [...xs,2]", "++"],
        ["[...[...xs,1],2]", "--"],
    ];
    const errors = [];
    for (const [rhs, expected] of cases) {
        try {
            const actual = trace(list(rhs), program => api.growthTrace(program, false));
            if (actual !== expected) {
                errors.push({ rhs, expected, actual });
            }
        } catch (error) {
            errors.push({ rhs, error: String(error) });
        }
    }
    const texts = [
        ['s=s+"x"', "*"],
        ["s+=part()", "*"],
        ['s=s+part()+"y"', "*"],
        ["s=`${s}${n}`", "*"],
        ['s=(s+part())+"y"', "*"],
        ['s=b?s+"q":""', "*"],
        ['s=b?s+"q":t+"q"', "*="],
        ['s=b?s:s+"q"', "*"],
        ['s=(b?s:t)+"q"', "="],
        ['s=(b?s+"1":t)+part()', "=*"],
        ['s=`${s+"1"}${part()}`', "*"],
        ["s=s+s", "="],
        ["const v:borrow<string>=s; s=s+v", "="],
        ["const v:borrow<string>=t; s=s+v", "*"],
        ["a[0]+=a[1]", "="],
        ["a[0]+=t", "*"],
        ["const rest=a.slice(1); a=[...a,...rest]", "--"],
        ["const rest:borrow<string[]>=a; a=[...a,...rest]", "--"],
        ['const l=["q"]; const rest=l.slice(1); a=[...a,...rest]', "+-"],
        ["w.out+=t", "*"],
        ['s="x"+s', "="],
        ['t=s+"x"', "="],
        ["s=s+change(s)", "="],
        ["s=s+read(s)", "*"],
        ['w.out=w.out+"x"', "*"],
        ['w.out+="x"', "*"],
        ['a[0]+="x"', "*"],
        ["w.out=w.out+w.out", "="],
        ["w.out=w.out+w.other", "*"],
        ["const v:borrow<string>=w.out; w.out=w.out+v", "="],
    ];
    const names =
        'function part():string { return "y"; } function read(v:string):string { return v; } ' +
        'function change(v:mut<string>):string { v="z"; return "y"; } ' +
        "export function f(b:boolean,n:int32,w:mut<{out:string,other:string}>,a:mut<string[]>):void " +
        '{ let s="a"; let t="b"; ';
    for (const [statement, expected] of texts) {
        try {
            const actual = trace(names + statement + "; }", program => api.growthTrace(program, false));
            if (actual !== expected) {
                errors.push({ statement, expected, actual });
            }
        } catch (error) {
            errors.push({ statement, error: String(error) });
        }
    }
    assert.deepEqual(errors, []);
    assert.throws(() => trace(list("[...xs,1]"), program => api.growthTrace(program, true)), /Foreign growth point/);
});

test("the selected store keeps the half-open assignment range in its original module", async () => {
    const trace = await runner();
    const text = "export function f():void { let xs:int32[]=[1]; xs=[...xs,2]; }";
    const site = trace(text, (await client).storeRange);
    assert.deepEqual([site.instance, site.source, text.slice(site.start, site.end)], ["app", "entry", "xs=[...xs,2];"]);
});

test("a repeated indexed write needs the same saved index", async () => {
    const trace = await runner();
    const loop = statement =>
        trace(
            'export function f(b:boolean):void { let a:string[]=["a","b"]; const i:uint32=0; while(b) ' +
                statement +
                "; }",
        );
    assert.equal(loop('a[i]+="!"'), "[join:copy copy+ ]");
    assert.equal(loop('a[i]=a[i]+"!"'), "[join:copy copy ]");
    assert.equal(loop('a[0]=a[1]+"!"'), "[join:copy copy ]");
});

test("walks preserve point numbers and comparisons keep their immediate obligations", async () => {
    const api = await compileClient("test/verify/random/placement.tsonic.ts");
    assert.equal(api.distinctQuestions(), true);
    assert.equal(api.sameVisits(), true);
    assert.throws(() => api.unrecordedPredecessors(), /Unrecorded predecessors/);
    for (const count of [1, 2, 20_000]) {
        assert.equal(api.comparisonChain(count), true);
    }
    for (const same of [true, false]) {
        assert.equal(api.comparisonCycle(same), true);
    }
});

test("straight copies settle only the requested pairs and their defining transfers", async () => {
    const api = await compileClient("test/verify/random/placement.tsonic.ts");
    for (const width of [16, 32, 64]) {
        const count = api.copyComparisons(width);
        assert.ok(count >= width && count <= 2 * width + 2, JSON.stringify({ width, count }));
    }
});

test("one failing edge still reports distinct owners that require finish", async () => {
    const trace = await runner();
    const text =
        "class K { @finish end(this: owned<K>): void {} } " +
        'export function f(k: owned<K>, j: owned<K>): void { throw new Error("x"); }';
    const at = text.indexOf("throw");
    assert.throws(() => trace(text), { message: "FINISH02@" + at + ",FINISH02@" + at });
});

test("prefix reuse accounts for the common suffix of a cleanup choice", async () => {
    const api = await compileClient("test/verify/random/placement.tsonic.ts");
    assert.equal(api.prefixAfterSelect(false), true);
    assert.equal(api.prefixAfterSelect(true), false);
});

test("ownership charges a scope end or lost result before any journal change", async () => {
    const trace = await runner();
    trace("export function f(): int32 { { const a = 1; const b = 2; } return 3; }", () => true);
    const { chargeEnd } = await client;
    for (const loss of [false, true]) {
        for (const part of [false, true]) {
            const cost = (loss ? 1 : 2) + Number(part);
            for (let left = 0; left < cost; left++) {
                assert.equal(chargeEnd(left, loss, part, 0), true, JSON.stringify({ left, loss, part }));
            }
            assert.equal(chargeEnd(cost, loss, part, cost), true, JSON.stringify({ cost, loss, part }));
        }
    }
});

test("the failed root end of a constructor input releases the receiver exactly once", async () => {
    const api = await compileClient("test/verify/random/placement.tsonic.ts");
    assert.equal(api.receiverOnFailure(false), true);
    assert.equal(api.receiverOnFailure(true), true);
});

test("a return survives a successful input end and is lost once on its failure", async () => {
    const trace = await runner();
    const text = "export function give(a: owned<Task<int32>>, b: owned<Task<int32>>): Task<int32> { return move(b); }";
    assert.equal(trace(text, (await client).lossAfterEnd), true);
});

test("a failing clear ends the saved range once before leaving the collection", async () => {
    const trace = await runner();
    const text = "export function empty(xs: mut<Task<int32>[]>): void { xs.clear(); }";
    assert.equal(trace(text, (await client).oneRange), true);
});

test("a moved producer retains its own delayed failure independently of the other task", async () => {
    const trace = await runner();
    const tasks = `
        async function fail(b: boolean): Task<int32> { if (b) throw new Error("later"); return 1; }
        async function ok(): Task<int32> { return 2; }`;
    for (const [first, second, expected] of [
        ["fail(b)", "ok()", "NF"],
        ["ok()", "fail(b)", "FN"],
    ]) {
        const body = `export async function run(b: boolean): Task<int32> {
            const a = ${first}; const other = ${second}; const next = move(a);
            const x = await move(other); const y = await move(next);
            return x + y;
        }`;
        assert.equal(trace(tasks + body, (await client).awaits), expected);
    }
});

test("an unchanged input supplies its field through widening while an explicit copy stays", async () => {
    const trace = await runner(true);
    const api = await client;
    const prefix =
        "type Field = { text: string }; " +
        'function measure(text: string | null): uint32 { return text === null || text === "" ? 0 : 1; } ';
    for (const [type, field, expected] of [
        ["Field", "field.text", true],
        ["mut<Field>", "field.text", true],
        ["Field", "field.text.clone()", false],
    ]) {
        const source = prefix + "export function run(field: " + type + "): uint32 { return measure(" + field + "); }";
        assert.equal(
            trace(source, assembly => api.readsOriginalArgument(assembly, 0)),
            expected,
            source,
        );
    }
});

test("closing an await ends the outstanding request even when its result requires finish", async () => {
    const trace = await runner();
    const source = `class K { @finish end(this: owned<K>): void {} }
        export async function g(): Task<int32> { const k = await f(); move(k).end(); return 1; }
        export async function f(): Task<K> { return new K(); }
        export function main(): void {}`;
    assert.equal(trace(source, (await client).closesRequest), true);
});

test("reading a sibling preserves an incoming field, while a later change requires the snapshot", async () => {
    const trace = await runner(true);
    const { readsOriginalArgument } = await client;
    const observe = assembly => readsOriginalArgument(assembly, 0);
    const measure = 'function measure(s: string, n: uint32): uint32 { return s === "" ? 0 : n; } ';
    for (const field of ["source: string", "readonly source: borrow<string, source>"]) {
        const receiver =
            `class View { ` +
            field +
            `; at: uint32;
            constructor(source: string) { this.source = source; this.at = 0; } } `;
        for (const type of ["View", "mut<View>"]) {
            const source =
                measure +
                receiver +
                `export function run(x: ` +
                type +
                `): uint32 {
                return measure(x.source, x.at);
            }`;
            assert.equal(trace(source, observe), true, source);
            assert.equal(trace(source.replace("x.source,", "x.source.clone(),"), observe), false, source);
        }
    }
    const change =
        measure +
        `type View = { source: string, at: uint32 };
        function grow(x: mut<View>): uint32 { x.source += "cd"; return x.source === "" ? 0 : 1; }
        export function run(x: mut<View>): uint32 { return measure(x.source, grow(x)); }`;
    assert.equal(trace(change, observe), false);
});

test("an incoming element uses the saved index and requires a stable list through the call", async () => {
    const trace = await runner(true);
    const { readsOriginalArgument } = await client;
    const observe = assembly => readsOriginalArgument(assembly, 0);
    const source = `function read(s: string, n: uint32): uint32 { return s === \"\" ? 0 : n; }
        function shift(i: mut<uint32>): uint32 { i += 1; return i; }
        function index(i: uint32): uint32 { return i; }
        export function run(xs: string[], i: uint32): uint32 {
            let j: uint32 = i;
            return read(xs[index(j)], shift(j));
        }`;
    assert.equal(trace(source, observe), true);
    assert.equal(trace(source.replace("xs[index(j)]", "xs[index(j)].clone()"), observe), false);
    const changed = source.replace("xs: string[]", "xs: mut<string[]>").replace("shift(j)", "grow(xs)");
    assert.equal(
        trace('function grow(xs: mut<string[]>): uint32 { xs.push("next"); return xs.len(); } ' + changed, observe),
        false,
    );
});

test("a checked payload supplies a read until the union can change", async () => {
    const trace = await runner(true);
    const { readsOriginalArgument } = await client;
    const types = `class A implements Copy { readonly name: string; constructor(s: string) { this.name = s; } }
        class B implements Copy { readonly tag: int32; constructor(n: int32) { this.tag = n; } }
        function equal(a: A, b: A): boolean { return a.name === b.name; } `;
    for (const [arg, expected] of [
        ["x", true],
        ["x.clone()", false],
    ]) {
        const source =
            types +
            `export function run(a: A, x: A | B): boolean {
            if (is<A>(x)) return equal(a, ` +
            arg +
            `);
            return false;
        }`;
        assert.equal(
            trace(source, assembly => readsOriginalArgument(assembly, 1)),
            expected,
            source,
        );
    }
    const change =
        types +
        `function replace(x: mut<A | B>): A { x = new B(1); return new A("b"); }
        export function run(x: mut<A | B>): boolean {
            if (is<A>(x)) return equal(x, replace(x));
            return false;
        }`;
    assert.equal(
        trace(change, assembly => readsOriginalArgument(assembly, 0)),
        false,
    );
});

test("borrowing the receiver for a second argument leaves a read of its field intact", async () => {
    const trace = await runner(true);
    const { readsOriginalArgument } = await client;
    const source = `function unit(text: string, offset: uint32): uint32 { return text === "" ? 0 : offset; }
        class Reader {
            source: string;
            constructor(s: string) { this.source = s; }
            index(): uint32 { return this.source === "" ? 0 : 1; }
            reset(this: mut<Reader>): uint32 { this.source = ""; return 0; }
        }
        export function run(x: Reader): uint32 { return unit(x.source, x.index()); }`;
    const observe = assembly => readsOriginalArgument(assembly, 0);
    assert.equal(trace(source, observe), true);
    assert.equal(trace(source.replace("x.source,", "x.source.clone(),"), observe), false);
    assert.equal(
        trace(source.replace("x: Reader", "x: mut<Reader>").replace("x.index()", "x.reset()"), observe),
        false,
    );
});

test("a call checks the simultaneous change loans at the read in this round", async () => {
    const trace = await runner(true);
    const { readsOriginalArgument } = await client;
    for (const [name, order, expected] of [
        ["loop", 0, true],
        ["earlier", 1, true],
        ["later", 0, false],
        ["other", 0, false],
        ["receiver", 1, false],
        ["replaced", 0, false],
        ["moved", 0, false],
    ]) {
        const source = types + "export function run(): int32 { " + programs[name][0] + " }";
        assert.equal(
            trace(source, assembly => readsOriginalArgument(assembly, order)),
            expected,
            name,
        );
    }
});
