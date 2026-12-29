import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/rust";
import { shared } from "../support/adapter.mjs";

const { build } = await shared("current.mjs");
const { limits } = await shared("read.mjs");

function unit(module, text, rows = {}) {
    const path = module + ".ts";
    const named = Object.entries(rows).map(([name, facts]) => ({ name, facts, id: module + "#" + name }));
    return { instance: "app", module, logical: path, path, text, bytes: Buffer.from(text), named };
}

function checked(edge, source) {
    const root = unit("app", source);
    const project = { modules: [root, edge], roots: [["app", "app"]], library: true, maps: [], limits };
    const result = api.checkSource(build(api, project));
    assert.ok(result.program, JSON.stringify(result.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    return { program: result.program, options };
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
    assert.equal(api.emitRust(missing.program, missing.options).diagnostic.code, "RUST_LINK");
    const { program, options } = host({ ...total, runtime: "target.linux" });
    const result = api.emitRust(program, options);
    assert.equal(result.diagnostic, null);
    assert.match(result.project.files.find(row => row.path === "lib.rs").text, /cfg!\(target_os = "linux"\)/);
    api.linkFunction(options, "elsewhere#linux", "other::query");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "none", null, null, "safe");
    assert.match(api.emitRust(program, options).diagnostic.message, /already has a provider/);
});

test("the stack query is independent of the module and declaration names", () => {
    const edge = unit("place", "export declare function trace(): string;", {
        trace: { ...total, fails: true, thread: "program", runtime: "diagnostics.stack" },
    });
    const { program, options } = checked(
        edge,
        'import { trace } from "./place"; export function capture(): string { return trace(); }',
    );
    const result = api.emitRust(program, options);
    assert.equal(result.diagnostic, null);
    assert.match(result.project.files.find(row => row.path === "lib.rs").text, /Backtrace::force_capture/);
});

test("a closed renamed pointer method uses the element and the receiver address", () => {
    const edge = unit(
        "raw",
        `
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
                sendable: false,
                shareable: false,
                types: [{ takes: "any" }],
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
    const { program, options } = checked(
        edge,
        `import { first } from "./raw";
        export function replace(x: mut<Slice<int32>>): int32 {
            if (x.count === 0) return 0;
            const p = unsafe(() => first<int32>(x)).cast<uint32>().cast<int32>();
            const value = unsafe(() => p.get());
            unsafe(() => p.put(7));
            return value;
        }`,
    );
    const result = api.emitRust(program, options);
    assert.equal(result.diagnostic, null);
    const source = result.project.files.map(row => row.text).join("\n");
    assert.match(source, /core::ptr::NonNull<i32>/);
    assert.match(source, /\.cast::<u32>\(\)/);
    assert.match(source, /\.cast::<i32>\(\)/);
    assert.match(source, /\.read\(\)/);
    assert.match(source, /\.write\(value\)/);
});

test("a read address starts at the slice offset without an exclusive loan", () => {
    const edge = unit(
        "raw",
        `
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
                sendable: false,
                shareable: false,
                types: [{ takes: "any" }],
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
    const { program, options } = checked(
        edge,
        `import { at } from "./raw";
        export function second(data: int32[]): int32 {
            if (data.count < 2) return 0;
            const p = unsafe(() => at<int32>(data.slice(1)));
            return unsafe(() => p.get());
        }`,
    );
    const result = api.emitRust(program, options);
    assert.equal(result.diagnostic, null);
    const source = result.project.files.map(row => row.text).join("\n");
    assert.match(source, /(_v\d+): &\s*\[i32\][^{]*\{\s*return core::ptr::NonNull::from\(\1\)\.cast\(\)/);
    assert.doesNotMatch(source, /to_vec\(|&mut \[i32\]/);
});

test("two declarations of process.slot share one published owner per closed payload", () => {
    const signature = name =>
        "export declare function " + name + "<T extends Send & Sync>(factory: owned<() => T>): Shared<T>;";
    const facts = {
        ...total,
        runtime: "process.slot",
        fails: true,
        reenters: true,
        types: [{ takes: "any" }],
        callsThroughResult: "none",
        inputs: [{ calls: ["during"], accepts: "passes", keeps: false }],
    };
    const edge = unit("slots", signature("one") + signature("two"), { one: facts, two: facts });
    const { program, options } = checked(
        edge,
        `import { one, two } from "./slots";
        type Alias = int32;
        function create(): int32 { return 42; }
        function other(): uint32 { return 7; }
        export function read(): int32 {
            const a = one<int32>(create);
            const b = two<Alias>(create);
            const c = one<uint32>(other);
            return a.value + b.value + int32(c.value);
        }`,
    );
    const result = api.emitRust(program, options);
    assert.equal(result.diagnostic, null);
    const root = result.project.files.find(row => row.path === "lib.rs").text;
    assert.equal(root.match(/static OWNER: std::sync::OnceLock/g)?.length, 2);
    assert.equal(root.match(/TryRelease::try_release/g)?.length, 2);
    assert.match(
        root,
        /ACTIVE\.get\(\).*GATE\.lock\(\).*ACTIVE\.set\(true\).*ACTIVE\.set\(false\).*OWNER\.get_or_init/s,
    );
});

function iteratorProgram(body, conversion, failslater) {
    const declaration = "export declare function values(): Sequence<int32>;";
    const edge = unit("steps", declaration, { values: { ...total, failslater, failsclose: true } });
    const { program, options } = checked(edge, 'import { values } from "./steps"; ' + body);
    api.linkFunction(options, "steps#values", "native::values");
    api.linkValue(options, conversion);
    api.linkNeeds(options, "none", null, "native::close", "safe");
    return api.emitRust(program, options);
}

test("a single external traversal runs a concrete iterator and closes early exactly once", () => {
    const body = "export function read(): int32 { for (const value of values()) return value; return 0; }";
    for (const fails of [false, true]) {
        const recipe = fails ? "iterator(item-io(direct))" : "iterator(direct)";
        const result = iteratorProgram(body, recipe, fails);
        assert.equal(result.diagnostic, null);
        const root = result.project.files.find(row => row.path === "lib.rs").text;
        assert.match(root, /for value in std::iter::from_fn/);
        assert.doesNotMatch(root, /sequence::cursor/);
        assert.equal(root.match(/close\(&mut source\)/g)?.length, 1);
        assert.equal(root.includes("Some(Failed(error))"), fails);
        assert.equal(root.includes("| Ok("), fails);
        assert.equal(root.includes("fault::from_native(error"), fails);
    }
    const rejected = iteratorProgram(body, "iterator(item-io(direct))", false);
    assert.equal(rejected.diagnostic?.code, "RUST_LINK");
});

test("renamed endpoint roles share retirement and require the selected File payload", () => {
    const owner = { category: "owner", release: "platform", sendable: true, shareable: true };
    const edge = unit(
        "io",
        `
        export declare class Resource {}
        export declare class Port implements Copy {
            claim(): Pin;
        }
        export declare class Pin {
            number(): int32;
        }
        export declare function own(resource: owned<Resource>): Port;
        export declare function resource(pin: Pin): borrow<Resource, pin>;
        export declare function end(port: Port): void;
    `,
        {
            Resource: owner,
            Port: { runtime: "io.endpoint", category: "handle", identity: true, sendable: true, shareable: true },
            own: { ...total, runtime: "io.adopt", inputs: [{}] },
            "Port.claim": { ...total, runtime: "io.acquire", fails: true, receiver: {} },
            Pin: { ...owner, runtime: "io.lease" },
            resource: { ...total, runtime: "io.file", fails: true, inputs: [{ escapes: "result" }] },
            "Pin.number": { ...total, runtime: "io.descriptor", receiver: { escapes: "no" } },
            end: { ...total, runtime: "io.close", fails: true, inputs: [{}] },
        },
    );
    const source = `import { Resource, own, resource, end } from "./io";
        export function run(file: owned<Resource>): int32 {
            const port = own(move(file));
            const alias = port;
            const pin = port.claim();
            end(alias);
            resource(pin);
            return pin.number();
        }`;
    for (const link of ["std::fs::File", "other::File"]) {
        const { program, options } = checked(edge, source);
        api.linkClass(options, "io#Resource", link);
        const result = api.emitRust(program, options);
        if (link !== "std::fs::File") {
            assert.match(result.diagnostic.message, /endpoint payload/);
            continue;
        }
        assert.equal(result.diagnostic, null);
        const rust = result.project.files.map(row => row.text).join("\n");
        assert.match(rust, /Arc::ptr_eq/);
        assert.match(rust, /lock\(\)\.unwrap\(\)\.take\(\)/);
        assert.match(rust, /lock\(\)\.unwrap\(\)\.clone\(\)/);
        assert.match(rust, /AsRawFd::as_raw_fd/);
        assert.match(rust, /core::ptr::from_ref\(file\.as_ref\(\)\)/);
    }
});

test("executor slots share aliases, retire at shutdown and stay separate from process slots", () => {
    const local = {
        ...total,
        thread: "program",
        runtime: "loop.slot",
        fails: true,
        reenters: true,
        types: [{ takes: "any" }],
        callsThroughResult: "none",
        inputs: [{ calls: ["during"], accepts: "passes", keeps: false }],
    };
    const edge = unit(
        "local",
        `
        export declare function here<T>(factory: owned<() => T>): Shared<T>;
        export declare function there<T>(factory: owned<() => T>): Shared<T>;
        export declare function all<T extends Send & Sync>(factory: owned<() => T>): Shared<T>;
        export declare function elapsed(): int64;
    `,
        {
            here: local,
            there: local,
            all: { ...local, thread: "any", runtime: "process.slot" },
            elapsed: { ...total, thread: "program", runtime: "loop.idle", fails: true },
        },
    );
    const { program, options } = checked(
        edge,
        `import { here, there, all, elapsed } from "./local";
        function make(): int32 { return 20; }
        export function run(): int64 {
            const a = here<int32>(make);
            const b = there<int32>(make);
            const c = all<int32>(make);
            return elapsed() + int64(a.value + b.value + c.value);
        }`,
    );
    const result = api.emitRust(program, options);
    assert.equal(result.diagnostic, null);
    const root = result.project.files.find(file => file.path === "lib.rs").text;
    assert.equal(root.match(/static OWNER: std::sync::OnceLock/g)?.length, 1);
    assert.equal(root.match(/static OWNER: std::cell::RefCell/g)?.length, 1);
    assert.equal(root.match(/wait::at_end/g)?.length, 1);
    assert.match(root, /OWNER\.take\(\).*TryRelease::try_release/);
    assert.match(root, /wait::idle_time\(\).as_nanos\(\)/);
});

test("a claim mutates the offered field of the caught report", () => {
    const edge = unit("claims", "export declare function take(e: mut<Error>): boolean;", {
        take: { ...total, runtime: "failure.claim", inputs: [{ escapes: "no", writes: ["contents", "none"] }] },
    });
    const { program, options } = checked(
        edge,
        `import { take } from "./claims";
        export function first(): boolean {
            let error = new Error("original");
            if (!take(error)) return false;
            return !take(error);
        }`,
    );
    const result = api.emitRust(program, options);
    assert.equal(result.diagnostic, null);
    const rust = result.project.files.map(row => row.text).join("\n");
    assert.match(rust, /!std::mem::replace\(&mut _v\d+\.offered, true\)/);
});
