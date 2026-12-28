import assert from "node:assert/strict";
import { test } from "node:test";
import * as target from "@tsonic/javascript";
import { accepted, collect, emitted } from "../../../scripts/project.mjs";
import { checked, run, selected } from "../../support/source.mjs";

test("a module imports its runtime files once, and only what it uses", async () => {
    const sources = [
        "export function same(x:int32):int32 { return x; }",
        "export function sum(n:int32):int32 { return checked(checked(n + n) * n); }",
    ];
    const roots = sources.map((text, i) => ({ instance: "app", module: "root" + i + ".ts", bytes: Buffer.from(text), named: null }));
    const program = accepted(target, await collect(target, false, roots, {}));
    const project = emitted(target, selected(program), target.createOptions(false));
    assert.deepEqual(project.runtime, ["fault.mjs"]);
    const moduleOf = name => project.files.find(file => file.path === project.exports.find(e => e.name === name).module).text;
    assert.doesNotMatch(moduleOf("same"), /import/);
    const second = moduleOf("sum");
    assert.equal(second.match(/import .* from "\.\/runtime\/fault\.mjs";/g).length, 1);
    assert.equal(second.match(/const site = /g).length, 1);
});

test("a program without checks needs no runtime file", async () => {
    const { text, project, api } = await run("export function nothing():void {}");
    assert.deepEqual(project.runtime, []);
    assert.equal(api.nothing(), undefined);
    assert.equal(text, "function nothing() {}\nexport { nothing };\n");
});

// Each depth is the last admissible source level, including the work at the bottom.
const forms = {
    branches: [128, "if (x) ", ""],
    alternatives: [127, "if (!x) {} else ", ""],
    loops: [127, "while (x) ", ""],
    scopes: [128, "{", "}"],
    handlers: [63, "try {", "}catch (e) { n=0; }"],
    finalizers: [42, "try {} finally {", "}"],
    closures: [42, "{ let f = ():void => { n += 1; ", " }; f(); }"],
};

for (const [name, [depth, head, tail]] of Object.entries(forms)) test("nested source blocks up to the shared limit: " + name, async () => {
    const middle = name === "loops" ? "return n+1;" : "n+=1;";
    const source = size => "export function count(x:boolean):int32 { let n=4;" + head.repeat(size) + middle + tail.repeat(size) + "return n; }";
    const { api } = await run(source(depth));
    const expected = name === "closures" ? depth + 5 : 5;
    assert.equal(api.count(true), expected);
    assert.equal(api.count(false), ["branches", "alternatives", "loops"].includes(name) ? 4 : expected);
    const root = { instance: "app", module: "main.ts", bytes: Buffer.from(source(depth + 1)), named: null };
    const { program, limit } = target.checkSource(await collect(target, false, [root], {}));
    assert.equal(program, null);
    assert.equal(limit.dimension, "depth");
});

const chain = (size, row) => Array.from({ length: size }, (_, i) => row(i + 1)).join("\n");

test("one thousand flat cases return values without nesting the writer", async () => {
    const cases = chain(1000, i => "case " + i + ": return " + (3 * i) + ";");
    const { api, text } = await run("export function choose(x:int32):int32 {switch (x) {" + cases + "default:return -1;}}");
    for (let i = 1; i <= 1000; ++i) assert.equal(api.choose(i), 3 * i);
    assert.equal(api.choose(0), -1);
    assert.equal(api.choose(1001), -1);
    assert.equal(text.match(/case \d+:/g)?.length, 1000);
});

test("a later test prepares its arguments and can fail only after earlier tests miss", async () => {
    const cases = chain(90, i => "if (probe(" + i + ")) return " + i + "; else ");
    const { api } = await run("export function choose(probe:(x:int32)=>boolean):int32 {" + cases + "return -1;}");
    for (const stop of [1, 45, 90, 91]) {
        const log = [];
        const probe = i => { log.push(i); if (i > stop) throw Error("too late"); return i === stop; };
        assert.equal(api.choose(probe), stop <= 90 ? stop : -1);
        assert.deepEqual(log, Array.from({ length: Math.min(90, stop) }, (_, i) => i + 1));
    }
    let calls = 0;
    assert.throws(() => api.choose(i => { calls++; if (i === 75) throw Error("stop"); return false; }), /stop/);
    assert.equal(calls, 75);
});

function classes(count) {
    return chain(count, i => {
        const inside = i === 1 ? "int32" : "T" + (i - 1);
        return "class T" + i + " implements Copyable { inside:" + inside + "; constructor(x:owned<" + inside + ">) { this.inside=move(x); } }";
    });
}

test("copy helpers follow 300 nested classes and leave the two values independent", async () => {
    const { api } = await run(classes(300) +
        "export function twice(v:owned<T300>): {left:T300,right:T300} {return {left:copy(v),right:move(v)};}" +
        "export function edit(v:mut<T1>):void { v.inside += 1; }");
    let value = 1;
    for (let i = 0; i < 300; ++i) value = { inside: value };
    let { left, right } = api.twice(value);
    for (let i = 0; i < 300; ++i) {
        assert.notEqual(left, right);
        if (i === 299) api.edit([left], 0);
        left = left.inside;
        right = right.inside;
    }
    assert.deepEqual([left, right], [2, 1]);
});

function constant(depth, shared) {
    const values = chain(depth, i => "const v" + i + " = new T" + i + "(" + (i === 1 ? "7" : "copy(v" + (i - 1) + ")") + ");");
    const name = "T" + depth, slot = "v" + depth;
    return classes(depth) + "\n" + (shared
        ? values + "\nexport function get(): " + name + " {return copy(" + slot + ");}"
        : "function value(): " + name + " {" + values + "return move(" + slot + ");}\nexport function get(): " + name + " {return comptime(value());}");
}

test("nested constants reach 256 levels and refuse the next one at its origin", async () => {
    for (const shared of [false, true]) {
        const { api } = await run(constant(256, shared));
        let item = api.get();
        for (let i = 0; i < 256; ++i) item = item.inside;
        assert.equal(item, 7);
        const source = constant(257, shared);
        const request = selected(await checked(source));
        const { project, diagnostic, internal } = target.emitJavaScript(request, target.createOptions(false));
        assert.equal(project, null);
        assert.equal(internal, null);
        const { code, message, site } = diagnostic;
        assert.deepEqual([code, message, site.source], ["JS_LIMIT", "Constant is nested too deep", "main.ts"]);
        assert.ok(site.start >= source.indexOf(shared ? "const v257" : "export function get") && site.start < source.length);
    }
});

test("a long expression gets names", async () => {
    const steps = chain(100, i => "const v" + i + "=" + "step(".repeat(50) + "v" + (i - 1) + ")".repeat(50) + ";");
    const { text, api } = await run("export function all(step:(x:int32)=>int32,n:int32):int32 {const v0=n;" + steps + "return v100;}");
    assert.equal(api.all(x => x + 1 | 0, 1), 5001);
    assert.match(text, /step\(step\(step\(/);
});

test("long expressions around closures in closures do not add up", async () => {
    // Keep each expression within the source limit. Each activation nests
    // ten closures, with ninety function applications around each one.
    const group = depth => {
        let body = "return x;";
        for (let i = 0; i < depth; ++i) {
            const wrap = chain(9, k => "const f" + k + "=" + "same(".repeat(10) +
                "move(f" + (k - 1) + ")" + ")".repeat(10) + ";");
            body = "const f0 = (x:int32):int32 => {" + body + "};" + wrap + "return f9(x);";
        }
        return "export function all" + depth + "(same:(v:owned<Action>)=>Action,x:int32):int32 {" + body + "}";
    };
    const { api } = await run("type Action=(x:int32)=>int32;" + group(10) + group(3));
    let calls = 0;
    const same = value => { calls += 1; return value; };
    for (let i = 0; i < 38; ++i) assert.equal(api.all10(same, 6), 6);
    assert.equal(api.all3(same, 6), 6);
    assert.equal(calls, 383 * 90);
});

test("private construction, independent copies and a method named then", async () => {
    const { text, api } = await run(`
        class Ticket implements ImplicitlyCopyable {
            n:int32
            constructor(n:int32) { this.n=n }
            read():int32 { return this.n }
            then():int32 { return this.n+1 }
        }
        export function cost(n:int32):int32 {
            const a=new Ticket(n)
            let b=copy(a)
            b.n+=2
            return b.read()+a.then()
        }
    `);
    assert.equal(api.cost(3), 9);
    assert.match(text, /class Ticket \{/);
    assert.match(text, /new Ticket\(n\)/);
    assert.match(text, /\.read\(\)/);
    assert.doesNotMatch(text, /\.then\(|\n    then\(/);
});

test("an exposed class accepts plain and cloned data in a worker profile", async () => {
    const { text, api } = await run(`
        class Point {
            x:int32
            constructor(n:int32) { this.x=n }
            read():int32 { return this.x }
        }
        export function make(n:int32):Point { return new Point(n) }
        export function read(p:Point):int32 { return p.read() }
    `, { worker: true });
    assert.doesNotMatch(text, /class Point\b/);
    assert.equal(api.read({ x: 7 }), 7);
    assert.equal(api.read(structuredClone(api.make(5))), 5);
});

test("a closed generic class has a distinct receiver for each specialization", async () => {
    const { text, api } = await run(`
        class Cell<T> {
            n:int32
            constructor(n:int32) { this.n=n }
            read():int32 { return this.n }
        }
        export function two(n:int32):int32 {
            return new Cell<int32>(n).read() + new Cell<string>(n+1).read()
        }
    `);
    assert.equal(api.two(5), 11);
    assert.equal(text.match(/class Cell\w* \{/g)?.length, 2);
});

test("a field-only change uses the object, a forwarded replacement keeps its address", async () => {
    const { text, api } = await run(`
        class Counter {
            n:int32
            constructor(n:int32) { this.n=n }
            inc(this:mut<Counter>):void { this.n+=1 }
            reset(this:mut<Counter>):void { replace(this) }
        }
        function replace(c:mut<Counter>):void { c=new Counter(17) }
        export function run(n:int32):int32 {
            let a=new Counter(n)
            a.inc()
            const i=a.n
            a.reset()
            return i+a.n
        }
    `);
    assert.equal(api.run(3), 21);
    assert.match(text, /\.inc\(\)/);
    assert.match(text, /function replace\(\w+, \w+\)/);
});

test("a drop that mutates a field of a borrowed owner receives the object", async () => {
    const { text, api } = await run(`
        class Counted {
            total:mut<int32>
            constructor(total:mut<int32>) { this.total=total }
            @drop end(this:mut<Counted>):void { this.total+=1 }
        }
        export function count(n:int32):int32 {
            let total=n
            { const item=new Counted(total) }
            return total
        }
    `);
    assert.equal(api.count(3), 4);
    assert.doesNotMatch(text, /const box = \[value\]/);
});

test("two private deliveries use their selected receiver method", async () => {
    const { text, api } = await run(`
        interface Shape { area():int32 }
        class Square implements Shape {
            n:int32
            constructor(n:int32) { this.n=n }
            area():int32 { return this.n*this.n }
        }
        class Rectangle implements Shape {
            a:int32
            b:int32
            constructor(a:int32,b:int32) { this.a=a; this.b=b }
            area():int32 { return this.a*this.b }
        }
        function value(x:Shape):int32 { return x.area() }
        export function measure(n:int32):int32 {
            const s=new Square(n)
            const r=new Rectangle(n,2)
            return value(s)+value(r)
        }
    `);
    assert.equal(api.measure(3), 15);
    assert.match(text, /return x\.area\(\)/);
    assert.doesNotMatch(text, /_view|\$m0/);
});

test("a borrowed interface with an exposed receiver keeps the public slot", async () => {
    const { text, api } = await run(`
        interface Shape { area():int32 }
        class Square implements Shape {
            n:int32
            constructor(n:int32) { this.n=n }
            area():int32 { return this.n*this.n }
        }
        export function value(x:Shape):int32 { return x.area() }
        export function measure(n:int32):int32 {
            const s=new Square(n)
            return value(s)
        }
    `);
    assert.equal(api.measure(4), 16);
    assert.match(text, /\$m0/);
});

test("indexed loops keep the binding of a round and continue to the step", async () => {
    const { text, api } = await run(`
        export function sum(xs:int32[]):int32 {
            let n:int32=0
            for (const x of xs) { if (x<0) continue; n+=x }
            return n
        }
    `);
    const xs = [1, -2, 4];
    xs[Symbol.iterator] = () => { throw Error("unexpected iterator"); };
    assert.equal(api.sum(xs), 5);
    assert.match(text, /for \(let index = 0; index < xs\.length; index\+\+\)/);
    assert.match(text, /xs\[index\]/);
});

test("constant alternatives leave no pure comparisons behind", async () => {
    const { text, api } = await run(`
        export function known():int32 {
            const x:int32=2
            switch(x) { case 1:return 1; case 2:return 2; default:return 3 }
        }
    `);
    assert.equal(api.known(), 2);
    assert.doesNotMatch(text, /if \(false\)|x === \d+;/);
});

test("a known arrow with no owned ends needs no release probe", async () => {
    const { api, text } = await run(`
        export function closed(n:int32):int32 {
            const f = (x:int32):int32 => x+n
            return f(3)
        }
    `);
    assert.equal(api.closed(4), 7);
    assert.doesNotMatch(text, /release|finally|let route/);
});

test("an empty owner body still runs its end exactly once", async () => {
    const { api, text } = await run(`
        class Log {
            n:int32
            constructor(n:int32) { this.n=n }
            @drop end(this:mut<Log>):void { this.n+=1 }
        }
        export function dispose(it:owned<Log>):void {}
    `);
    const it = { n: 4 };
    api.dispose(it);
    assert.equal(it.n, 5);
    assert.doesNotMatch(text, /try \{\}|finally/);
});

test("a return through finally evaluates the result before the finalizer", async () => {
    const { api, text } = await run(`
        export function choose(n:int32):int32 {
            let x=n
            try { if(n>0) return x; return x+1 }
            finally { x=17 }
        }
    `);
    assert.equal(api.choose(3), 3);
    assert.equal(api.choose(-3), -2);
    assert.doesNotMatch(text, /let waiting|return \$\d+/);
});

test("only the endpoints of the same text can disappear", async () => {
    const { api, text } = await run(`
        export function whole(s:string):string { return s.slice(s.start,s.end) }
        export function foreign(s:string,t:string):string { return s.slice(t.start,s.end) }
        export function reversed(s:string):string { return s.slice(s.end,s.start) }
    `);
    assert.match(text, /function whole\(s\) \{\s+return s;/);
    assert.equal(api.whole("🗺"), "🗺");
    assert.equal(api.foreign("ab", "ab"), "ab");
    assert.throws(() => api.foreign("ab", "ac"));
    assert.throws(() => api.reversed("ab"));
});

test("scalar traversal advances on continue and evaluates its input once", async () => {
    const { api, text } = await run(`
        function read(s:string, times:mut<uint32>):string { times+=1; return s }
        export function sum(s:string):uint32 {
            let n:uint32=0
            for(const c of read(s,n)) { if(c===0) continue; n+=c }
            return n
        }
    `);
    assert.equal(api.sum("a\0😀"), 98 + 0x1f600);
    assert.equal(api.sum(""), 1);
    assert.match(text, /\.codePointAt\(index\)/);
});

test("presence of a text match preserves a checked starting place", async () => {
    const { api, text } = await run(`
        export function has(s:string,t:string):boolean { return s.find(t)!==null }
        export function lacks(s:string,t:string):boolean { return s.findLast(t)===null }
        export function after(s:string,t:string):boolean { return s.find("x",t.end)!==null }
    `);
    assert.equal(api.has("abc",""), true);
    assert.equal(api.lacks("abc","ab"), false);
    assert.equal(api.after("x","x"), false);
    assert.throws(() => api.after("x","y"));
    assert.doesNotMatch(text, /findText|findLast/);
    assert.match(text, /s\.includes\(t\)/);
});

test("a native pattern test resets its cursor on every call", async () => {
    const { api, text } = await run(`
        export function check(s:string):boolean { return /x/.test(s) }
    `);
    assert.deepEqual(["x","x","a","x"].map(api.check), [true,true,false,true]);
    assert.match(text, /\.lastIndex = 0;\s+return \w+\.test\(s\)/);
});

test("discarded collection results keep the mutation and its bounds", async () => {
    const { api, text } = await run(`
        export function change(i:uint32):uint32 {
            let xs:int32[]=[1,2]
            let set=new Set<int32>()
            set.add(1)
            set.add(1)
            xs.remove(i)
            xs.pop()
            xs.pop()
            return set.count+xs.count
        }
    `);
    assert.equal(api.change(0), 1);
    assert.throws(() => api.change(2));
    assert.match(text, /\.add\(1\);/);
    assert.match(text, /\.splice\(i, 1\);/);
    assert.match(text, /\n +xs\.pop\(\);/);
});

test("indexed row initialization makes independent rows", async () => {
    const { api, text } = await run(`
        export function grid(n:int32):int32 {
            let a=new int32[4][8]()
            a[0][1]=n
            return a[0][1]+a[1][1]
        }
    `);
    assert.equal(api.grid(4), 4);
    assert.match(text, /rows\[i\] = new Array\(8\)\.fill\(0\)/);
    assert.doesNotMatch(text, /\.map\(/);
});

test("complete constant fills use one allocation and keep element bounds", async () => {
    const { api, text } = await run(`
        export function bytes(n:uint8):uint32 {
            let xs:uint8[]=[]
            for(let i:uint32=0;i<8;i+=1) xs.add(n)
            return uint32(xs[7])+xs.count
        }
        export function numbers(n:int32):int32 {
            let xs:int32[]=[]
            for(let i:uint32=0;i<8;i+=1) xs.add(n)
            return xs[7]
        }
        export function fixed(n:int32):int32 {
            let xs=new int32[8]()
            for(let i:uint32=0;i<8;i+=1) xs[i]=n+int32(i)
            return xs[7]
        }
    `);
    assert.equal(api.bytes(255), 263);
    assert.equal(api.numbers(-12), -12);
    assert.equal(api.fixed(5), 12);
    assert.match(text, /new Uint8Array\(8\)/);
    assert.equal(text.match(/new Array\(8\)/g)?.length, 2);
    assert.doesNotMatch(text, /addByte|\.push\(|\.fill\(/);
    assert.match(text, /bounds\(/);
});

test("observable list prefixes and incomplete array writes retain initialization", async () => {
    const { api, text } = await run(`
        export function prefixes():uint32 {
            let xs:uint32[]=[]
            for(let i:uint32=0;i<8;i+=1) xs.add(xs.count)
            return xs[6]
        }
        export function partial(stop:uint32):int32 {
            let xs=new int32[8]()
            for(let i:uint32=0;i<8;i+=1) { if(i===stop) continue; xs[i]=9 }
            return xs[7]
        }
    `);
    assert.equal(api.prefixes(), 6);
    assert.equal(api.partial(7), 0);
    assert.equal(api.partial(1), 9);
    assert.match(text, /\.push\(/);
    assert.match(text, /\.fill\(0\)/);
});

test("a private plain spread copies into a separate array", async () => {
    const { api, text } = await run(`
        export function copyItems(n:int32):int32 {
            const xs:int32[]=[n,3]
            let out=[...xs]
            out[0]=7
            return xs[0]+out[1]
        }
    `);
    assert.equal(api.copyItems(20), 23);
    assert.match(text, /\[\.\.\.xs\]/);
    assert.doesNotMatch(text, /appendAll/);
});

test("an external array spread keeps indexed reads and ignores a custom iterator", async () => {
    const { api } = await run(`
        export function copyItems(xs:int32[]):int32 {
            let out=[...xs]
            return out[0]
        }
    `);
    const xs = [12];
    xs[Symbol.iterator] = () => { throw Error("custom iterator"); };
    assert.equal(api.copyItems(xs), 12);
});

test("a private scalar map stores zero directly and distinguishes an absent key", async () => {
    const { api, text } = await run(`
        export function values(n:int32):int32 {
            let m=new Map<int32,int32>()
            m.set(3,7)
            m.set(3,n)
            return (m.get(3) ?? -1)+(m.get(4) ?? 5)
        }
    `);
    assert.equal(api.values(0), 5);
    assert.equal(api.values(3), 8);
    assert.match(text, /m\.set\(3, n\)/);
    assert.match(text, /m\.get\(3\) \?\? null/);
    assert.doesNotMatch(text, /runtime\/map/);
});

test("an indexed read keeps cells at every use of the closed map", async () => {
    const { api, text } = await run(`
        export function first(n:int32):int32 {
            let m=new Map<int32,int32>()
            m.set(0,n)
            return m[0]
        }
        export function second(n:int32):int32 {
            let m=new Map<int32,int32>()
            m.set(1,n)
            return m.get(1) ?? -1
        }
    `);
    assert.equal(api.first(10), 10);
    assert.equal(api.second(11), 11);
    assert.equal(text.match(/put\(m,/g)?.length, 2);
});

test("a local Shared without observers needs one handle and no count", async () => {
    const { api, text } = await run(`
        export function read(n:int32):int32 {
            const x=new Shared<int32>(n)
            const y=copy(x)
            return x.value+y.value
        }
    `);
    assert.equal(api.read(11), 22);
    assert.match(text, /const y = x;/);
    assert.doesNotMatch(text, /runtime\/shared|release/);
});

test("a local weak observer keeps the count until the last owner", async () => {
    const { api, text } = await run(`
        function make(n:int32):Weak<int32> {
            const x=new Shared<int32>(n)
            const y=copy(x)
            return y.weak()
        }
        export function expired(n:int32):boolean { return make(n).upgrade()===null }
    `);
    assert.equal(api.expired(7), true);
    assert.match(text, /retain\(/);
    assert.match(text, /leave\(/);
});
