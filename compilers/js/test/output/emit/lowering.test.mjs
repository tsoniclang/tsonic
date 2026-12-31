import { checkScalarIteration } from "../shape.mjs";
import { installed, exercise } from "../../support/project.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { run } from "../../support/source.mjs";

test("independent copies have plain data and free methods including then", async () => {
    const { text, api } = await run(`
        class Ticket implements Copy {
            n:int32
            constructor(n:int32) { this.n=n }
            read():int32 { return this.n }
            then():int32 { return this.n+1 }
        }
        export function cost(n:int32):int32 {
            const a=new Ticket(n)
            let b=a
            b.n+=2
            return b.read()+a.then()
        }
    `);
    assert.equal(api.cost(3), 9);
    assert.match(text, /function read\(/);
    assert.match(text, /function then\(/);
    assert.doesNotMatch(text, /class Ticket |new Ticket\(|\.read\(|\.then\(|\n    then\(/);
});

test("an immutable copy shares the constructed object with its methods", async () => {
    const { text, api } = await run(`
        class Ticket implements Copy {
            readonly n: int32;
            constructor(n: int32) { this.n = n; }
            read(): int32 { return this.n; }
        }
        export function cost(n: int32): int32 {
            const a = new Ticket(n);
            const b = a;
            return a.read() + b.read();
        }`);
    assert.equal(api.cost(3), 6);
    assert.match(text, /class Ticket \{/);
    assert.match(text, /new Ticket\(n\)/);
    assert.doesNotMatch(text, /function read\(|function copyTicket\(/);
});

test("an ordinary private instance keeps its declared method", async () => {
    const { text, api } = await run(`
        class Ticket {
            n:int32
            constructor(n:int32) { this.n=n }
            read():int32 { return this.n }
        }
        export function cost(n:int32):int32 {
            const ticket=new Ticket(n)
            return ticket.read()
        }
    `);
    assert.equal(api.cost(3), 3);
    assert.match(text, /class Ticket \{/);
    assert.match(text, /new Ticket\(n\)/);
    assert.match(text, /\.read\(\)/);
});

test("an exposed class accepts plain and cloned data in a worker profile", async () => {
    const { text, api } = await run(
        `
        class Point {
            x:int32
            constructor(n:int32) { this.x=n }
            read():int32 { return this.x }
        }
        export function make(n:int32):Point { return new Point(n) }
        export function read(p:Point):int32 { return p.read() }
    `,
        { worker: true },
    );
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

test("one private delivery passes the receiver without an interface wrapper", async () => {
    const { text, api } = await run(`
        interface Source { value(): int32; }
        class One implements Source {
            n: int32;
            constructor(n: int32) { this.n = n; }
            value(): int32 { return this.n; }
        }
        function read(s: Source): int32 { return s.value(); }
        export function run(n: int32): int32 { const s = new One(n); return read(s); }
    `);
    assert.equal(api.run(4), 4);
    assert.match(text, /return read\(s\);/);
    assert.doesNotMatch(text, /_view|\.methods/);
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
    assert.doesNotMatch(text, /_view|\.methods/);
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
    assert.match(text, /\.methods\.area\(/);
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
    xs[Symbol.iterator] = () => {
        throw Error("unexpected iterator");
    };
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

test("the positions of another string and reversed endpoints fail", () => {
    const output = installed(
        `
        import { slice, start, end } from "common:text";
        export function whole(s:string):string { return s.slice(s.start(),s.end()) }
        export function foreign(s:string,t:string):string { return s.slice(t.start(),s.end()) }
        export function reversed(s:string):string { return s.slice(s.end(),s.start()) }
    `,
        ["whole", "foreign", "reversed"],
    );
    exercise(
        output,
        `
        assert.equal(api.whole("🗺"), "🗺");
        assert.equal(api.foreign("ab", "ab"), "ab");
        assert.throws(() => api.foreign("ab", "ac"));
        assert.throws(() => api.reversed("ab"));
    `,
    );
});

test("scalar traversal advances on continue and evaluates its input once", async () => {
    const { api, text } = await run(`
        function read(s:string, times:mut<uint32>):string { times+=1; return s }
        export function sum(s:string):uint32 {
            let n:uint32=0
            for(const c of read(s,n)) { if(c.code===0) continue; n+=c.code }
            return n
        }
    `);
    assert.equal(api.sum("a\0😀"), 98 + 0x1f600);
    assert.equal(api.sum(""), 1);
    checkScalarIteration(text);
});

test("presence of a text match preserves a checked starting place", () => {
    const output = installed(
        `
        import { find, findLast, end } from "common:text";
        export function has(s:string,t:string):boolean { return s.find(t)!==null }
        export function lacks(s:string,t:string):boolean { return s.findLast(t)===null }
        export function after(s:string,t:string):boolean { return s.find("x",t.end())!==null }
    `,
        ["has", "lacks", "after"],
    );
    exercise(
        output,
        `
        assert.equal(api.has("abc", ""), true);
        assert.equal(api.lacks("abc", "ab"), false);
        assert.equal(api.after("x", "x"), false);
        assert.throws(() => api.after("x", "y"));
    `,
    );
});

test("a pattern test starts at the beginning on every call", () => {
    const output = installed(
        `
        import { literal } from "common:pattern";
        export function check(s:string):boolean { return /x/.test(s) }
    `,
        ["check"],
        { slash: { module: "common:pattern", export: "literal" } },
    );
    exercise(output, 'assert.deepEqual(["x", "x", "a", "x"].map(api.check), [true, true, false, true]);');
});

test("discarded collection results keep the mutation and its bounds", async () => {
    const { api, text } = await run(`
        export function change(i:uint32):uint32 {
            let xs:int32[]=[1,2]
            xs.remove(i)
            xs.pop()
            xs.pop()
            return xs.len()
        }
    `);
    assert.equal(api.change(0), 0);
    assert.throws(() => api.change(2));
    assert.match(text, /\.splice\(i, 1\);/);
    assert.equal(text.match(/popItem\(xs\);/g)?.length, 2);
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

test("lists and a fixed array that a loop fills keep their element bounds", async () => {
    const { api, text } = await run(`
        export function bytes(n:uint8):uint32 {
            let xs:uint8[]=[]
            for(let i:uint32=0;i<8;i+=1) xs.push(n)
            return uint32(xs[7])+xs.len()
        }
        export function numbers(n:int32):int32 {
            let xs:int32[]=[]
            for(let i:uint32=0;i<8;i+=1) xs.push(n)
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
    assert.equal(text.match(/new Array\(8\)/g)?.length, 1);
    assert.match(text, /bounds\(/);
});

test("a later index check keeps calls and distinct failures in source order", async () => {
    const { api } = await run(`
        function mark(log: mut<int32>, digit: int32, fail: int32): int32 {
            log = log * 10 + digit;
            if (digit === fail) {
                if (digit === 1) throw new Error("first");
                throw new Error("second");
            }
            return digit;
        }
        function pair(a: int32, b: int32): int32 { return 10 * a + b; }
        export function check(kind: int32, fail: int32, index: uint32): int32 {
            let log: int32 = 0;
            const digits: int32[] = [2];
            try {
                if (kind === 0) {
                    const result = \`\${mark(log, 1, fail)}:\${mark(log, digits[index], fail)}\`;
                    if (result !== "1:2") return -1;
                } else if (kind === 1) {
                    if (pair(mark(log, 1, fail), mark(log, digits[index], fail)) !== 12) return -2;
                } else if (kind === 2) {
                    const result: int32[] = [mark(log, 1, fail), mark(log, digits[index], fail)];
                    if (result[0] !== 1 || result[1] !== 2) return -3;
                } else {
                    if (mark(log, 1, fail) + mark(log, digits[index], fail) !== 3) return -4;
                }
            } catch (error) {
                if (error.message === "first") return 100 + log;
                if (error.message === "second") return 200 + log;
                return 300 + log;
            }
            return log;
        }
    `);
    for (let kind = 0; kind < 4; kind++) {
        assert.equal(api.check(kind, 0, 0), 12);
        assert.equal(api.check(kind, 1, 0), 101);
        assert.equal(api.check(kind, 2, 0), 212);
        assert.equal(api.check(kind, 1, 1), 101);
        assert.equal(api.check(kind, 0, 1), 301);
    }
});

test("a checked local index and a push keep their operands and fault order", async () => {
    const { text, api } = await run(`
        function next(position: mut<uint32>): uint32 { position += 1; return position; }
        export function choose(n: uint32): uint32 {
            let rows: uint32[] = [];
            rows.push(9);
            rows.push(15);
            let index = n;
            rows[index] = 11;
            const first = rows[index];
            let position = index;
            const second = rows[next(position)];
            return first + second + position;
        }
        export function divide(count: int32, by: int32): int32 {
            let sum: int32 = 0;
            for (let i: int32 = 0; i < count; i += 1) sum += i / (by + (i & 7)) + i % (by + (i & 3));
            return sum;
        }
    `);
    assert.equal(api.choose(0), 27);
    assert.throws(() => api.choose(1));
    assert.throws(() => api.choose(2));
    assert.match(text, /pushItem\(rows, 9\)/);
    assert.match(text, /rows\[index\] = 11;/);
    assert.match(text, /const first = at\(rows, index\)/);
    assert.equal(api.divide(4, 2), 6);
    assert.throws(() => api.divide(3, 0));
    assert.doesNotMatch(text, /const sum_\d+ = sum;/);
});

test("observable list prefixes and incomplete array writes retain initialization", async () => {
    const { api, text } = await run(`
        export function prefixes():uint32 {
            let xs:uint32[]=[]
            for(let i:uint32=0;i<8;i+=1) xs.push(xs.len())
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
    assert.match(text, /pushItem\(/);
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
    xs[Symbol.iterator] = () => {
        throw Error("custom iterator");
    };
    assert.equal(api.copyItems(xs), 12);
});

test("an incoming list pattern uses positions even with a custom iterator", async () => {
    const { api } = await run(`
        export function take(xs: owned<int32[]>): int32 {
            const [first = 0, ...tail] = move(xs);
            return first + tail[0];
        }
    `);
    const xs = [4, 9];
    xs[Symbol.iterator] = () => {
        throw Error("custom iterator");
    };
    assert.equal(api.take(xs), 13);
});

test("indexed and optional reads agree on a present zero and distinguish a missing key", () => {
    const output = installed(
        `
        import { Map } from "common:collections";
        export function values(n:int32):int32 {
            let m=new Map<int32,int32>()
            m.set(3,7)
            m.set(3,n)
            return m[3]+(m.get(3) ?? -1)+(m.get(4) ?? 5)
        }
    `,
        ["values"],
    );
    exercise(output, "assert.equal(api.values(0), 5); assert.equal(api.values(3), 11);");
});

test("a weak observer expires after both strong owners leave", () => {
    const output = installed(
        `
        import { Arc, Weak } from "common:arc";
        function make(n:int32):Weak<int32> {
            const x=new Arc<int32>(n)
            const y=x.clone()
            if (x.value+y.value !== n+n) throw new Error("lost owner")
            return y.downgrade()
        }
        export function expired(n:int32):boolean { return make(n).upgrade()===null }
    `,
        ["expired"],
    );
    exercise(output, "assert.equal(api.expired(7), true);");
});

test("union tests keep only ambiguous payloads tagged", async () => {
    const { text, api } = await run(`
        function pick(n:int32):string|int32 { if(n>3) return n; return "zero" }
        function both(n:int32):float64|int32 { if(n>3) return n; return 2.5 }
        export function which(n:int32):int32 { const x=pick(n); if(is<int32>(x)) return x; return 0 }
        export function number(n:int32):int32 { const x=both(n); if(is<int32>(x)) return x; return 0 }
    `);
    assert.match(text, /typeof x === "number"/);
    assert.match(text, /x\.tag ===/);
    assert.match(text, /return "zero";/);
    for (const f of [api.which, api.number]) {
        assert.deepEqual([f(1), f(5)], [0, 5]);
    }
});

test("nested modular arithmetic reduces before observation and retains division faults", async () => {
    const { text, api } = await run(`
        export function wide(n:int64,m:int64):int64 {return n*m+n}
        export function chain(n:uint64,m:uint64):uint64 {return (n+m)-(n*m)}
        export function divide(n:int64,m:int64):int64 {return (n+m)/m}
    `);
    assert.match(text, /BigInt\.asIntN\(64, n \* m \+ n\)/);
    assert.match(text, /BigInt\.asUintN\(64, n \+ m - n \* m\)/);
    const max = (1n << 63n) - 1n;
    assert.equal(api.wide(max, 2n), max - 2n);
    assert.equal(api.chain(max, max), BigInt.asUintN(64, 2n * max - max * max));
    assert.equal(api.divide(max, 2n), -max / 2n);
    assert.doesNotMatch(text, /throw divisor\(/);
    assert.throws(
        () => api.divide(max, 0n),
        e => e.category === "ZeroDivisor" && e.operation === "Divide",
    );
});

test("compareExchange evaluates both inputs before the read and returns the old value", () => {
    const output = installed(
        `
        import { Atomic } from "common:atomic";
        function change(a:Atomic<int32>, digit:int32):int32 { a.store(a.load()*10+digit); return digit }
        export function check():int32 {
            const a=new Atomic<int32>(0);
            const old=a.compareExchange(change(a,1),change(a,2));
            if(old!==12 || a.load()!==12) return -1;
            a.compareExchange(12,3);
            return a.load();
        }
    `,
        ["check"],
    );
    exercise(output, "assert.equal(api.check(), 3);");
});

test("exhaustive synchronous pulls use for of and failing close keeps priority", async () => {
    const { text, api } = await run(`
        function* range(n:owned<int32>):Sequence<int32> {
            for(let i:int32=0; i<n; i+=1) yield i;
        }
        export function sum(n:int32):int32 {
            let s:int32=0;
            for (const x of range(n)) s+=x;
            return s;
        }
        function* failing():Sequence<int32> {
            try { yield 1; } finally { throw new Error("close"); }
        }
        export function fail():void {
            for (const x of failing()) { if(x===1) throw new Error("body"); }
        }
    `);
    assert.match(text, /for \(const \w+ of /);
    assert.match(text, /\.next\(\)/);
    assert.equal(api.sum(4), 6);
    assert.throws(api.fail, { message: "close" });
});

test("the counted iterator persists across requests and closes before the first delivery", async () => {
    const { api, text } = await run(`
        export function* numbers(n:owned<int32>):Sequence<int32> {
            for(let i:int32=0;i<n;i+=1) yield i;
        }
        export function consume(rows:owned<Sequence<int32>>):int32 {
            let sum:int32=0;
            for (const item of move(rows)) sum+=item;
            return sum;
        }
        export function first(rows:owned<Sequence<int32>>):int32 {
            for (const item of move(rows)) { if (item>0) return item; }
            return -1;
        }
        export function* products(n:owned<int32>):Sequence<int32> {
            for(let i:int32=0;i<n;i+=1) yield i*i;
        }
    `);
    const body = name => text.slice(text.indexOf("function " + name + "(")).split("\n}\n")[0];
    // Without a way out of the body the loop of JavaScript ends the sequence itself.
    assert.match(body("consume"), /for \(const item of rows\)/);
    assert.match(body("first"), /openItems\(/);
    assert.match(text, /function\* products/);
    const early = api.numbers(4);
    assert.equal(api.first(early), 1);
    assert.deepEqual(early.next(), { value: undefined, done: true });
    const cold = api.numbers(4),
        a = api.numbers(4),
        b = api.numbers(2);
    assert.equal(a[Symbol.iterator](), a);
    assert.deepEqual(cold.return(19), { value: 19, done: true });
    assert.deepEqual(cold.next(), { value: undefined, done: true });
    assert.deepEqual(cold.return(), { value: undefined, done: true });
    assert.deepEqual(a.next(), { value: 0, done: false });
    assert.deepEqual(a.next(), { value: 1, done: false });
    assert.equal(api.consume(a), 5);
    assert.equal(a.next().done, true);
    assert.deepEqual([...b], [0, 1]);
    assert.deepEqual([...api.numbers(-3)], []);
    assert.deepEqual([...api.products(4)], [0, 1, 4, 9]);
});

test("UTF-8 positions in emitted code reject bytes inside a scalar and beyond the end", () => {
    const output = installed(
        `
        import { at8, offset8, offset16, find, end } from "common:text";
        export function byte(text:string, n:uint32):int32 {
            const at = text.at8(n)
            if (at === null) return -1
            return int32(text.offset16(at))
        }
        export function last(text:string):uint32 { return text.offset8(text.end()) }
        export function before(text:string, part:string):uint32 {
            return text.offset8(text.find(part) ?? text.end())
        }
    `,
        ["byte", "last", "before"],
    );
    exercise(
        output,
        `
    assert.equal(api.before("a😀b", "b"), 5);
    assert.equal(api.last("a😀b"), 6);
    assert.deepEqual(
        Array.from({ length: 8 }, (_, n) => api.byte("a😀b", n)),
        [0, 1, -1, -1, -1, 3, 4, -1],
    );
    `,
    );
});

test("only a strictly bounded local with a single increment drops the wrap", async () => {
    const { text, api } = await run(`
        export function add(count: int32, delta: float64): float64 {
            let sum: float64 = 0.0;
            for (let index = 0; index < count; index += 1) {
                sum += delta;
            }
            return sum;
        }
        export function writes(count: int32): int32 {
            for (let index = 0; index < count; index += 1) {
                if (index !== 0) { return index; }
                index = 2147483647;
            }
            return 0;
        }
        export function inclusive(count: int32): int32 {
            for (let index = 2147483647; index <= count; index += 1) {
                if (index < 0) { return index; }
            }
            return 0;
        }
    `);
    assert.equal(api.add(4, 0.5), 2);
    assert.equal(api.writes(1), -2147483648);
    assert.equal(api.inclusive(2147483647), -2147483648);
    assert.match(text, /for \(let index = 0; index < count; index\+\+\)/);
    assert.match(text, /sum \+= delta;/);
    assert.equal(text.match(/index\+\+/g)?.length, 1);
});

test("a checked store uses its selected index once and fails before the right side", async () => {
    const { api } = await run(`
        function next(log: mut<int32[]>, i: uint32): uint32 {
            log.push(1);
            return i;
        }
        function value(log: mut<int32[]>): int32 {
            log.push(2);
            return 7;
        }
        export function store(i: uint32): int32 {
            let items: int32[] = [5];
            let log: int32[] = [];
            try {
                items[next(log, i)] = value(log);
            } catch (error) {
                return int32(log.len()) * 10 + items[0];
            }
            return int32(log.len()) * 10 + items[0];
        }
        export function direct(i: uint32): int32 {
            let items: int32[] = [3];
            items[i] = 6;
            return items[i];
        }
    `);
    assert.equal(api.store(0), 27);
    assert.equal(api.store(1), 15);
    assert.equal(api.direct(0), 6);
    assert.throws(() => api.direct(1), { category: "Bounds", operation: "Index" });
});
