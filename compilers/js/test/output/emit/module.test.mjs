import { installed, exercise } from "../../support/project.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import * as target from "@tsonic/javascript";
import { accepted, collect, emitted } from "../../../build/project.mjs";
import { checked, run, selected } from "../../support/source.mjs";

test("a module imports its runtime files once, and only what it uses", async () => {
    const sources = [
        "export function same(x:int32):int32 { return x; }",
        "export function sum(n:int32):int32 { return (2 / n) + (3 % n); }",
    ];
    const roots = sources.map((text, i) => ({
        instance: "app",
        module: "root" + i + ".ts",
        bytes: Buffer.from(text),
        named: null,
    }));
    const program = accepted(target, await collect(target, false, roots, {}));
    const project = emitted(target, selected(program), target.createOptions(false));
    assert.deepEqual(project.runtime, ["fault.mjs"]);
    const moduleOf = name =>
        project.files.find(file => file.path === project.exports.find(e => e.name === name).module).text;
    assert.doesNotMatch(moduleOf("same"), /import/);
    const second = moduleOf("sum");
    assert.equal(second.match(/import .* from "\.\.\/runtime\/fault\.mjs";/g).length, 1);
    assert.doesNotMatch(second, /const site = /);
    assert.match(second, /export function sum\(n\)/);
});

test("authored labels survive on loops and traversals without changing jump targets", async () => {
    const { text, api } = await run(`
        export function walk(values:int32[]):int32 {
            let sum = 0;
            rows: for (let i:int32 = 0; i < 2; i += 1) {
                loop: for (const n of values) {
                    if (n < 0) break rows;
                    sum += n;
                }
            }
            return sum;
        }`);
    assert.match(text, /rows: for \(/);
    assert.match(text, /loop: for \(/);
    assert.match(text, /break rows;/);
    assert.equal(api.walk([1, 3, -2]), 4);
    assert.equal(api.walk([1, 3]), 8);
});

test("a program without checks needs no runtime file", async () => {
    const { text, project, api } = await run("export function nothing():void {}");
    assert.deepEqual(project.runtime, []);
    assert.equal(api.nothing(), undefined);
    assert.equal(text, "export function nothing() {}\n");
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

for (const [name, [depth, head, tail]] of Object.entries(forms)) {
    test("nested source blocks up to the shared limit: " + name, async () => {
        const middle = name === "loops" ? "return n+1;" : "n+=1;";
        const source = size =>
            "export function count(x:boolean):int32 { let n=4;" +
            head.repeat(size) +
            middle +
            tail.repeat(size) +
            "return n; }";
        const { api } = await run(source(depth));
        const expected = name === "closures" ? depth + 5 : 5;
        assert.equal(api.count(true), expected);
        assert.equal(api.count(false), ["branches", "alternatives", "loops"].includes(name) ? 4 : expected);
        const root = { instance: "app", module: "main.ts", bytes: Buffer.from(source(depth + 1)), named: null };
        const { assembly: program, limit } = target.checkSource(await collect(target, false, [root], {}));
        assert.equal(program, null);
        assert.equal(limit.dimension, "depth");
    });
}

const chain = (size, row) => Array.from({ length: size }, (_, i) => row(i + 1)).join("\n");

test("one thousand flat cases return values without nesting the writer", async () => {
    const cases = chain(1000, i => "case " + i + ": return " + 3 * i + ";");
    const { api, text } = await run(
        "export function choose(x:int32):int32 {switch (x) {" + cases + "default:return -1;}}",
    );
    for (let i = 1; i <= 1000; ++i) {
        assert.equal(api.choose(i), 3 * i);
    }
    assert.equal(api.choose(0), -1);
    assert.equal(api.choose(1001), -1);
    assert.equal(text.match(/case \d+:/g)?.length, 1000);
});

test("a later test prepares its arguments and can fail only after earlier tests miss", async () => {
    const cases = chain(90, i => "if (probe(" + i + ")) return " + i + "; else ");
    const { api } = await run("export function choose(probe:(x:int32)=>boolean):int32 {" + cases + "return -1;}");
    for (const stop of [1, 45, 90, 91]) {
        const log = [];
        const probe = i => {
            log.push(i);
            if (i > stop) {
                throw Error("too late");
            }
            return i === stop;
        };
        assert.equal(api.choose(probe), stop <= 90 ? stop : -1);
        assert.deepEqual(
            log,
            Array.from({ length: Math.min(90, stop) }, (_, i) => i + 1),
        );
    }
    let calls = 0;
    assert.throws(
        () =>
            api.choose(i => {
                calls++;
                if (i === 75) {
                    throw Error("stop");
                }
                return false;
            }),
        /stop/,
    );
    assert.equal(calls, 75);
});

function classes(count) {
    return chain(count, i => {
        const inside = i === 1 ? "int32" : "T" + (i - 1);
        return (
            "class T" +
            i +
            " implements Clone { inside:" +
            inside +
            "; constructor(x:owned<" +
            inside +
            ">) { this.inside=move(x); } }"
        );
    });
}

test("copy helpers follow 300 nested classes and leave the two values independent", async () => {
    const { api } = await run(
        classes(300) +
            "export function twice(v:owned<T300>): {left:T300,right:T300} {return {left:v.clone(),right:move(v)};}" +
            "export function edit(v:mut<T1>):void { v.inside += 1; }",
    );
    let value = 1;
    for (let i = 0; i < 300; ++i) {
        value = { inside: value };
    }
    let { left, right } = api.twice(value);
    for (let i = 0; i < 300; ++i) {
        assert.notEqual(left, right);
        if (i === 299) {
            api.edit([left], 0);
        }
        left = left.inside;
        right = right.inside;
    }
    assert.deepEqual([left, right], [2, 1]);
});

function constant(depth, shared) {
    const values = chain(depth, i => {
        const previous = "v" + (i - 1);
        const input = i === 1 ? "7" : shared ? previous + ".clone()" : "move(" + previous + ")";
        return "const v" + i + " = new T" + i + "(" + input + ");";
    });
    const name = "T" + depth,
        slot = "v" + depth;
    return (
        classes(depth) +
        "\n" +
        (shared
            ? values + "\nexport function get(): " + name + " {return " + slot + ".clone();}"
            : "function value(): " +
              name +
              " {" +
              values +
              "return move(" +
              slot +
              ");}\nexport function get(): " +
              name +
              " {return comptime(value());}")
    );
}

test("a compiler limit reports its exact work count", () => {
    const limit = { dimension: "work", requested: 9007199254740993n };
    const api = { checkSource: () => ({ assembly: null, issue: null, limit, diagnostics: [] }) };
    assert.throws(() => accepted(api, null), { message: '{"dimension":"work","requested":"9007199254740993"}' });
});

test("nested constants reach 256 levels and refuse the next one at its origin", async () => {
    for (const shared of [false, true]) {
        const { api } = await run(constant(256, shared));
        let item = api.get();
        for (let i = 0; i < 256; ++i) {
            item = item.inside;
        }
        assert.equal(item, 7);
        const source = constant(257, shared);
        // Exercise the emitter limit independently of the constant evaluator's default 256 frames.
        const request = selected(await checked(source, {}, { evaluationFrames: 512 }));
        const { project, diagnostic, internal } = target.emitJavaScript(request, target.createOptions(false));
        assert.equal(project, null);
        assert.equal(internal, null);
        const { code, message, site } = diagnostic;
        // projectOf publishes module "entry" with physical path src/entry.ts.
        assert.deepEqual([code, message, site.source], ["JS_LIMIT", "Constant is nested too deep", "entry"]);
        assert.ok(
            site.start >= source.indexOf(shared ? "const v257" : "export function get") && site.start < source.length,
        );
    }
});

test("a long expression gets names", async () => {
    const steps = chain(100, i => "const v" + i + "=" + "step(".repeat(50) + "v" + (i - 1) + ")".repeat(50) + ";");
    const { text, api } = await run(
        "export function all(step:(x:int32)=>int32,n:int32):int32 {const v0=n;" + steps + "return v100;}",
    );
    assert.equal(
        api.all(x => (x + 1) | 0, 1),
        5001,
    );
    assert.match(text, /step\(step\(step\(/);
});

test("long expressions around closures in closures do not add up", async () => {
    // Keep each expression within the source limit. Each activation nests
    // ten closures, with ninety function applications around each one.
    const group = depth => {
        let body = "return x;";
        for (let i = 0; i < depth; ++i) {
            const wrap = chain(
                9,
                k => "const f" + k + "=" + "same(".repeat(10) + "move(f" + (k - 1) + ")" + ")".repeat(10) + ";",
            );
            body = "const f0 = (x:int32):int32 => {" + body + "};" + wrap + "return f9(x);";
        }
        return "export function all" + depth + "(same:(v:owned<Action>)=>Action,x:int32):int32 {" + body + "}";
    };
    const { api } = await run("type Action=(x:int32)=>int32;" + group(10) + group(3));
    let calls = 0;
    const same = value => {
        calls += 1;
        return value;
    };
    for (let i = 0; i < 38; ++i) {
        assert.equal(api.all10(same, 6), 6);
    }
    assert.equal(api.all3(same, 6), 6);
    assert.equal(calls, 383 * 90);
});

test("a checked list read and division keep their separate errors without runtime sites", async () => {
    const { text, api } = await run("export function read(xs:int32[],i:uint32):int32 {return 2 / xs[i]}");
    assert.match(text, /\bat\(xs, i\)/);
    assert.match(text, /divisor\("Divide"\)/);
    assert.doesNotMatch(text, /\bsite\b|main\.ts[:@]|packageInstance/);
    assert.equal(text.match(/from "\.\.\/runtime\/fault\.mjs"/g).length, 1);
    assert.equal(api.read([1], 0), 2);
    assert.throws(() => api.read([], 0), { category: "Bounds" });
    assert.throws(() => api.read([0], 0), { category: "ZeroDivisor" });
});

test("a direct return crosses the scope of a live local cell", () => {
    const output = installed(
        `
        import { Atomic } from "common:atomic";
        export function read(n:int32):int32 {
            const cell=new Atomic<int32>(n);
            if(cell.load()===0) return -1;
            return cell.load();
        }
    `,
        ["read"],
    );
    exercise(output, "assert.deepEqual([api.read(0), api.read(2)], [-1, 2]);");
});

test("the shared chain permits reversed operands and preserves the first duplicate and loop breaks", async () => {
    const { api, text } = await run(`
        export function reversed(s:string):int32 {
            if ("aa" === s) return 1;
            else if (s === "bb") return 2;
            else return 3;
        }
        export function duplicate(x:int32):int32 {
            if (x === 1) return 7;
            else if (x === 1) return 8;
            else return 9;
        }
        export function leaving(x:int32):int32 {
            for(let i:int32=0;i<3;i+=1) {
                if (x === 1) break;
                else if (x === 2) return 2;
                else return 3;
                return 4;
            }
            return 1;
        }
    `);
    assert.deepEqual(["aa", "bb", "cc"].map(api.reversed), [1, 2, 3]);
    assert.deepEqual([1, 2].map(api.duplicate), [7, 9]);
    assert.deepEqual([1, 2, 3].map(api.leaving), [1, 2, 3]);
    assert.match(text, /if \("aa" === s\)/);
    assert.doesNotMatch(text, /case 1:/);
});

test("a specialized switch shares its final tested destination with the miss", async () => {
    const { api } = await run(`
        function value<T>(x: T): int32 {
            switch (x) {
                case has<{ n: int32 }>: return x.n + value<T[]>([]);
                case is<string>: return 5;
                default: return 9;
            }
        }
        export function select(): int32 {
            return value({ n: 2 }) * 100 + value("a") * 10 + value(1);
        }
    `);
    assert.equal(api.select(), 1159);
});

test("coalescing a nullable class and a wider union preserves the tag on each path", async () => {
    const { api } = await run(`
        class A { n: int32; constructor(n: int32) { this.n = n; } }
        class B { n: int32; constructor(n: int32) { this.n = n; } }
        function first(take: boolean): A | null { return take ? new A(3) : null; }
        function other(take: boolean): A | B | null { return take ? new B(7) : null; }
        function read(x: A | B | null): int32 {
            if (is<A>(x)) return x.n;
            if (is<B>(x)) return x.n * 10;
            return -1;
        }
        export function select(take: boolean, fallback: boolean): int32 {
            const chosen = first(take) ?? other(fallback);
            return read(chosen);
        }
        export function either(take: boolean): int32 {
            return read(first(take) ?? new B(8));
        }
    `);
    assert.equal(api.select(true, false), 3);
    assert.equal(api.select(false, true), 70);
    assert.equal(api.select(false, false), -1);
    assert.equal(api.either(true), 3);
    assert.equal(api.either(false), 80);
});
