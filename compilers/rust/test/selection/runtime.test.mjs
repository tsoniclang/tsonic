import { runClient } from "../support/build.mjs";
import { caseApi } from "../support/adapter.mjs";
import { emitUniform } from "../support/boundary/frame.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/rust";
import { shared } from "../support/adapter.mjs";

const { build } = await shared("current.mjs");
const { projectOf } = await shared("read.mjs");

const { inlineDeclarations } = await shared("../program/build.mjs");

function unit(module, source, rows) {
    const declarations = Object.entries(rows).map(([name, facts]) => ({ name, facts }));
    return { instance: "app", module, logical: module + ".ts", text: inlineDeclarations(source, declarations) };
}

function checked(edge, source) {
    const project = projectOf({
        modules: [{ instance: "app", module: "app", logical: "app.ts", text: source }, edge],
        roots: [["app", "app"]],
        library: true,
        ambient: { app: ["lang:all"] },
    });
    const result = api.checkSource(build(caseApi, project));
    assert.ok(result.assembly, JSON.stringify(result.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    return { assembly: result.assembly, options };
}

const total = { thread: "any", fails: false, reenters: false, requires: "nothing", inputs: [] };

function host(facts) {
    const edge = unit("elsewhere", "export declare function linux(): boolean;", { linux: facts });
    return checked(
        edge,
        'import { linux as ask } from "./elsewhere"; export function query(): boolean { return ask(); }',
    );
}

test("only the role binds the target query and it cannot be overridden", () => {
    const missing = host(total);
    assert.equal(emitUniform(missing.assembly, missing.options).diagnostic.code, "RUST_LINK");
    const { assembly, options } = host({ ...total, runtime: "target.linux" });
    const result = emitUniform(assembly, options);
    assert.equal(result.diagnostic, null);
    assert.match(result.project.files.find(row => row.path === "lib.rs").text, /cfg!\(target_os = "linux"\)/);
    api.linkFunction(options, api.externals(assembly.program).find(site => site.name === "linux").id, "other::query");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "none", null, null, "safe");
    assert.match(emitUniform(assembly, options).diagnostic.message, /already has a provider/);
});

test("a closed renamed pointer method uses the element and the receiver address", () => {
    const edge = unit(
        "raw",
        `import { Copy, Plain } from "lang:capabilities";

        export declare class Addr<T extends Plain> implements Copy {
            cast<U extends Plain>(): Addr<U>;
            get(): T;
            put(value: T): void;
        }
        export declare function first<T extends Plain>(x: mut<Slice<T>>): Addr<T>;
    `,
        {
            Addr: {
                runtime: "pointer.Pointer",
                category: "handle",
                identity: true,
                types: [{ takes: "any", storage: "absent" }],
            },
            "Addr.cast": { ...total, runtime: "pointer.cast", receiver: {}, types: [{ takes: "any" }] },
            "Addr.get": {
                ...total,
                runtime: "pointer.read",
                receiver: {},
                requires: { text: "Read a live initialized element." },
            },
            "Addr.put": {
                ...total,
                runtime: "pointer.write",
                receiver: {},
                inputs: [{ escapes: "no" }],
                requires: { text: "Write one live exclusive element." },
            },
            first: {
                ...total,
                runtime: "pointer.address",
                types: [{ takes: "any" }],
                inputs: [{ escapes: "no", writes: ["none", "none"] }],
                requires: { text: "Keep the referenced storage stable." },
            },
        },
    );
    const { assembly, options } = checked(
        edge,
        `import { unsafe } from "lang:unsafe";
import { first } from "./raw";
        export function replace(x: mut<Slice<int32>>): int32 {
            if (x.len() === 0) return 0;
            const p = unsafe(() => first<int32>(x)).cast<uint32>().cast<int32>();
            const value = unsafe(() => p.get());
            unsafe(() => p.put(7));
            return value;
        }`,
    );
    const result = emitUniform(assembly, options);
    assert.equal(result.diagnostic, null);
    const source = result.project.files.map(row => row.text).join("\n");
    assert.match(source, /pub use core::ptr::NonNull as Addr;/);
    assert.match(source, /fn external_\d+\(argument: &mut \[i32\]\) -> Addr<i32>/);
    assert.match(source, /\.cast::<u32>\(\)/);
    assert.match(source, /\.cast::<i32>\(\)/);
    assert.match(source, /\.read\(\)/);
    // The method is one function of its own. It writes its input once through the address it got.
    const write = /pub fn (external_\d+)\((\w+): &[\w:]+<i32>, (\w+): i32\) \{[^}]*\{ \2\.write\(\3\) \}/.exec(source);
    assert.ok(write);
    assert.match(source, new RegExp(`\\b${write[1]}\\(&p, 7i32\\);`));
    assert.equal(source.match(/\.write\(/g).length, 1);
    runClient(
        result.project,
        "fn main() { let mut x = [3]; assert_eq!(library::replace(&mut x), 3); assert_eq!(x, [7]); }",
    );
});

test("a read address starts at the slice offset without an exclusive loan", () => {
    const edge = unit(
        "raw",
        `import { Copy, Plain } from "lang:capabilities";

        export declare class Addr<T extends Plain> implements Copy {
            get(): T;
        }
        export declare function at<T extends Plain>(view: Slice<T>): Addr<T>;
    `,
        {
            Addr: {
                runtime: "pointer.Pointer",
                category: "handle",
                identity: true,
                types: [{ takes: "any", storage: "absent" }],
            },
            "Addr.get": {
                ...total,
                runtime: "pointer.read",
                receiver: {},
                requires: { text: "Read a live initialized element." },
            },
            at: {
                ...total,
                runtime: "pointer.address",
                types: [{ takes: "any" }],
                inputs: [{ escapes: "no" }],
                requires: { text: "The view remains live and stationary. No write or retention through the address." },
            },
        },
    );
    const { assembly, options } = checked(
        edge,
        `import { unsafe } from "lang:unsafe";
import { at } from "./raw";
        export function second(data: int32[]): int32 {
            if (data.len() < 2) return 0;
            const p = unsafe(() => at<int32>(data.slice(1)));
            return unsafe(() => p.get());
        }`,
    );
    const result = emitUniform(assembly, options);
    assert.equal(result.diagnostic, null);
    const source = result.project.files.map(row => row.text).join("\n");
    assert.match(source, /(\w+): &\[i32\][^{]*\{\s*NonNull::from\(\1\)\.cast\(\)/);
    assert.doesNotMatch(source, /to_vec\(|&mut \[i32\]/);
});

function iteratorProgram(body, conversion, failslater) {
    const declaration = "export declare function values(): Sequence<int32>;";
    const edge = unit("steps", declaration, { values: { ...total, failslater, failsclose: true } });
    const { assembly, options } = checked(edge, 'import { values } from "./steps"; ' + body);
    api.linkFunction(
        options,
        api.externals(assembly.program).find(site => site.name === "values").id,
        "native::values",
    );
    api.linkValue(options, conversion);
    api.linkNeeds(options, "none", null, "native::close", "safe");
    return emitUniform(assembly, options);
}

test("an external iterator is one stored cursor that closes early exactly once", () => {
    const body = "export function read(): int32 { for (const value of values()) return value; return 0; }";
    for (const fails of [false, true]) {
        const recipe = fails ? "iterator(item-io(direct))" : "iterator(direct)";
        const result = iteratorProgram(body, recipe, fails);
        assert.equal(result.diagnostic, null);
        const root = result.project.files.find(row => row.path === "lib.rs").text;
        assert.equal(root.match(/sequence::cursor\(Steps\(/g)?.length, 1);
        assert.equal(root.match(/close\(&mut source\)/g)?.length, 1);
        assert.equal(root.includes(") = source.next() else { return Ok(None) }"), fails);
        assert.equal(root.includes("Failure::from(error"), fails);
    }
    const rejected = iteratorProgram(body, "iterator(item-io(direct))", false);
    assert.equal(rejected.diagnostic?.code, "RUST_LINK");
});

test("a claim mutates the offered field of the caught report", () => {
    const edge = unit("claims", "export declare function take(e: mut<Error>): boolean;", {
        take: { ...total, runtime: "failure.claim", inputs: [{ escapes: "no", writes: ["contents", "none"] }] },
    });
    const { assembly, options } = checked(
        edge,
        `import { take } from "./claims";
        export function first(): boolean {
            let error = new Error("original");
            if (!take(error)) return false;
            return !take(error);
        }`,
    );
    const result = emitUniform(assembly, options);
    assert.equal(result.diagnostic, null);
    const rust = result.project.files.map(row => row.text).join("\n");
    assert.match(rust, /!replace\(&mut \w+\.offered, true\)/);
});

test("a selected packed array copies its numeric lanes without a foreign Clone declaration", () => {
    const edge = unit(
        "lanes",
        `import { Copy, Plain } from "lang:capabilities";
        import { comptime } from "lang:comptime";
        export declare class Words<T extends int32 | uint32, N extends comptime<uint32>> implements Plain, Copy {}`,
        {
            Words: {
                runtime: "simd.Packed",
                category: "value",
                device: true,
                types: [{ takes: "any", storage: "stored" }],
            },
        },
    );
    const { assembly, options } = checked(
        edge,
        `import { Words } from "./lanes";
        export function duplicate(x: Words<int32, 3>): Words<int32, 3> { return x; }`,
    );
    const result = emitUniform(assembly, options);
    assert.equal(result.diagnostic, null);
    const source = result.project.files.map(row => row.text).join("\n");
    assert.match(source, /pub use tsonic_runtime::slice::Packed as Words;/);
    assert.match(source, /Words<i32, 3>/);
    runClient(result.project, "fn main() { let x = [3, 4, 5]; assert_eq!(library::duplicate(&x), x); }");
    assert.doesNotMatch(source, /\bx\.clone\(\)/);
});
