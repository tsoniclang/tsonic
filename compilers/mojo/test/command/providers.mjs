import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { commandSources, onMojo } from "../../build/command-package.mjs";
import { memoryCheck } from "../support/build.mjs";
import { builtBy, placed, run, runBuilt } from "../support/command.mjs";

test("a selected process slot reports the missing process owner at its use", () => {
    const at = placed("process-slot", "test/command/hello", []);
    writeFileSync(
        join(at, "src/store.ts"),
        `import { attr, native } from "lang:attributes";
import { Send, Sync } from "lang:capabilities";
attr(native({ runtime: "process.slot", callsThroughResult: "none", types: [{ takes: "any" }],
    fails: true, reenters: true, thread: "any", requires: "nothing" }),
    { make: native({ keeps: false, calls: ["during"], accepts: "passes" }) });
export declare function keep<T extends Send & Sync>(make: owned<() => T>): Shared<T>;
`,
    );
    const check = active => {
        const source = `import { keep } from "./store";
class State { readonly index: int32; constructor() { this.index = 1; } }
function make(): State { return new State(); }
function value(): int32 { const owner = keep<State>(make); return owner.value.index; }
export function main(): void { ${active ? "value();" : ""} }
`;
        writeFileSync(join(at, "src/main.ts"), source);
        return run(at, "check");
    };
    const unused = check(false);
    assert.equal(unused.code, 0, unused.errors);
    const used = check(true);
    assert.notEqual(used.code, 0);
    assert.match(used.errors, /src\/main\.ts:4:\d+ MOJO_LINK this target has no safe value for the whole process/);
    assert.equal(existsSync(join(at, "out/mojo/start.mojo")), false);
});

test("a checked pointer cast uses the closed element and preserves the address", () => {
    const at = placed("address-cast", "test/command/hello", []);
    writeFileSync(
        join(at, "src/address.ts"),
        `import { attr, native } from "lang:attributes";
import { Plain, Copy } from "lang:capabilities";
attr(native({ runtime: "pointer.Pointer", category: "handle", identity: true, types: [{ takes: "any" }] }), {
    asType: native({ fails: false, reenters: false, thread: "any", receiver: {}, runtime: "pointer.cast",
        types: [{ takes: "any" }], requires: "nothing" }),
    next: native({ fails: false, reenters: false, thread: "any", receiver: {}, runtime: "pointer.offset",
        requires: { text: "Stay within one block or at its end." } }),
    fetch: native({ fails: false, reenters: false, thread: "any", receiver: {}, runtime: "pointer.read",
        requires: { text: "Read one aligned live initialized element." } })
});
export declare class Address<T extends Plain> implements Copy {
    asType<U extends Plain>(): Address<U>;
    next(n: int64): Address<T>;
    fetch(): T;
}
`,
    );
    const source = `import { Address } from "./address";
import { unsafe } from "lang:unsafe";
function end(first: Address<uint32> | null): Address<uint32> | null {
    if (first === null) return null;
    const bytes = first.asType<uint8>();
    const past = unsafe(() => bytes.next(4));
    return past.asType<uint32>();
}
export function main(): void { if (end(null) !== null) throw new Error("unexpected address"); }
`;
    const entry = join(at, "src/main.ts");
    writeFileSync(entry, source);
    const result = builtBy(at);
    assert.equal(result.code, 0, result.errors);
    const output = readFileSync(join(at, "out/mojo/tsonic_program/project/main.mojo"), "utf8");
    assert.deepEqual(
        [...output.matchAll(/\.unsafe_bitcast\[(\w+)\]\(\)|\.unsafe_offset\(/g)].map(m => m[1] ?? "offset"),
        ["UInt8", "offset", "UInt32"],
    );
    assert.doesNotMatch(output, /unsafe_origin_cast|unsafe_from_address|unsafe_take_pointee|unsafe_write/);
    writeFileSync(
        entry,
        source.replace("return past.asType<uint32>();", "past.fetch(); return past.asType<uint32>();"),
    );
    const denied = run(at, "check");
    assert.notEqual(denied.code, 0);
    assert.match(denied.errors, /UNSAFE01/);
});

test("slice addresses keep the offset, the original storage and the access premise", () => {
    const at = placed("slice-address", "test/command/hello", []);
    writeFileSync(
        join(at, "src/address.ts"),
        `import { attr, native } from "lang:attributes";
import { Plain, Copy } from "lang:capabilities";
attr(native({ runtime: "pointer.Pointer", category: "handle", identity: true, types: [{ takes: "any" }] }), {
    fetch: native({ fails: false, reenters: false, thread: "any", receiver: {}, runtime: "pointer.read",
        requires: { text: "Read an initialized element." } }),
    store: [native({ fails: false, reenters: false, thread: "any", receiver: {}, runtime: "pointer.write",
        requires: { text: "Write one live element exclusively." } }), { value: native({ escapes: "no" }) }]
});
export declare class Address<T extends Plain> implements Copy {
    fetch(): T;
    store(value: T): void;
}
attr(native({ fails: false, reenters: false, thread: "any", types: [{ takes: "any" }],
    runtime: "pointer.address", requires: { text: "Keep the view live and read only." } }),
    { view: native({ escapes: "no" }) });
export declare function first<T extends Plain>(view: Slice<T>): Address<T>;
attr(native({ fails: false, reenters: false, thread: "any", types: [{ takes: "any" }],
    runtime: "pointer.address", requires: { text: "Keep the view live and respect its bounds." } }),
    { view: native({ escapes: "no", writes: ["none", "none"] }) });
export declare function edit<T extends Plain>(view: mut<Slice<T>>): Address<T>;
`,
    );
    const source = `import { first, edit } from "./address";
import { unsafe } from "lang:unsafe";
function read(xs: Slice<int32>): int32 {
    const at = unsafe(() => first<int32>(xs));
    return unsafe(() => at.fetch());
}
export function main(): void {
    let xs: int32[] = [3, 7, 11];
    if (read(xs.slice(1)) !== 7) throw new Error("offset");
    const p = unsafe(() => edit<int32>(xs.slice(2)));
    unsafe(() => p.store(19));
    if (xs[0] !== 3 || xs[1] !== 7 || xs[2] !== 19) throw new Error("storage");
    const end = unsafe(() => first<int32>(xs.slice(3)));
}
`;
    const entry = join(at, "src/main.ts");
    writeFileSync(entry, source);
    const made = builtBy(at);
    assert.equal(made.code, 0, made.errors);
    for (const call of ["first<int32>(xs)", "edit<int32>(xs.slice(2))"]) {
        writeFileSync(entry, source.replace("unsafe(() => " + call + ")", call));
        const denied = run(at, "check");
        assert.notEqual(denied.code, 0);
        assert.match(denied.errors, /UNSAFE01/);
    }
});

test("an immediate main enters the checked private driver and shares its poll type with an ordinary supplier", () => {
    const at = placed("private-driver", "test/command/hello", []);
    const file = join(at, "src/main.ts");
    for (const failing of [false, true]) {
        writeFileSync(
            file,
            `
function check(f: () => boolean): boolean { return f(); }
export async function main(): Task<void> {
    if (!check(() => true)) throw new Error("ordinary supplier");
    ${failing ? 'throw new Error("driver rejected");' : ""}
}
`,
        );
        const result = builtBy(at);
        assert.equal(result.code, failing ? 1 : 0, result.errors);
        if (failing) {
            assert.equal(result.errors.split("driver rejected").length, 2, result.errors);
        }
        const start = readFileSync(join(at, "out/mojo/start.mojo"), "utf8");
        assert.match(start, /import drive_main as program/);
        const manifest = JSON.parse(readFileSync(join(at, "out/mojo/manifest.json"), "utf8"));
        const text = manifest.files
            .filter(p => p.endsWith(".mojo") && !p.startsWith("tsonic_runtime/"))
            .map(p => readFileSync(join(at, "out/mojo", p), "utf8"))
            .join("\n");
        for (const name of ["submit", "halt", "inbox", "publish", "drain"]) {
            assert.ok(text.includes(`def ${name}(`), name);
        }
        assert.doesNotMatch(JSON.stringify(manifest.exports), /submit|halt|inbox|publish|drain/);
    }
});

test("a checked subscription carries its own answer through the private entry driver", () => {
    const at = placed("private-subscription", "test/command/hello", []);
    writeFileSync(
        join(at, "src/wait.ts"),
        `import { attr, native } from "lang:attributes";
type Delivered = (error: owned<Error | null>) => void;
type Register = (resume: owned<Delivered>) => void;
attr(native({ runtime: "task.suspend", thread: "program", requires: "nothing",
    reenters: true, fails: true, failslater: true, failsclose: true }), {
    register: native({ keeps: false, calls: ["during"], accepts: "native" }),
    detach: native({ keeps: true, calls: ["later"], accepts: "native" })
});
export declare function wait(register: owned<Register>, detach: owned<() => void>): Task<void>;
`,
    );
    writeFileSync(
        join(at, "src/main.ts"),
        `
import { wait } from "./wait.js";
function register(resume: owned<(error: owned<Error | null>) => void>): void { resume(null); }
function detach(): void {}
export async function main(): Task<void> {
    await wait(register, detach);
    await wait(register, detach);
    throw new Error("observed both answers");
}
`,
    );
    const app = builtBy(at);
    assert.equal(app.code, 1, app.errors);
    assert.equal(app.errors.split("observed both answers").length, 2, app.errors);
    const manifest = JSON.parse(readFileSync(join(at, "out/mojo/manifest.json"), "utf8"));
    const text = manifest.files
        .filter(p => p.endsWith(".mojo") && !p.startsWith("tsonic_runtime/"))
        .map(p => readFileSync(join(at, "out/mojo", p), "utf8"))
        .join("\n");
    assert.match(text, /struct SubscriptionTask/);
    assert.match(text, /\.join\(/);
    assert.match(text, /def listen\(/);
    assert.match(text, /answer_key/);
});

test("claim marks a complete caught failure once and the mark survives a rethrow", () => {
    const at = placed("claim-report", "test/command/hello", []);
    writeFileSync(
        join(at, "src/offers.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({ runtime: "failure.claim", fails: false, reenters: false, thread: "any", requires: "nothing" }),
    { report: native({ escapes: "no", writes: ["contents", "none"] }) });
export declare function mark(report: mut<Error>): boolean;
`,
    );
    writeFileSync(
        join(at, "src/main.ts"),
        `import { mark } from "./offers";
function first(problem: owned<Error>): void {
    let report = move(problem);
    if (!mark(report)) throw new Error("already claimed");
    throw move(report);
}
export function main(): void {
    try { first(new Error("saved")); }
    catch (failure) {
        let report = move(failure);
        if (mark(report) || report.message !== "saved") throw new Error("lost report");
    }
}
`,
    );
    const result = builtBy(at);
    assert.equal(result.code, 0, result.errors);
});

test("the idle role selects the broker function without a separate native counter", () => {
    const at = placed("idle-broker", "test/command/hello", []);
    writeFileSync(
        join(at, "src/timing.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({ runtime: "loop.idle", fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function count(): int64;
`,
    );
    writeFileSync(
        join(at, "src/main.ts"),
        `import { count } from "./timing";
export function main(): void { if (count() !== 73) throw new Error("counter"); }
`,
    );
    const result = builtBy(at);
    assert.equal(result.code, 0, result.errors);
    const main = readFileSync(join(at, "out/mojo/tsonic_program/project/main.mojo"), "utf8");
    assert.match(main, /elapsed\(/);
    assert.doesNotMatch(main, /measureidle|idletime|drive_main/);
});

test("a static query accepts defaulted struct parameters and keeps the method premise", () => {
    const at = placed("static-query", "test/command/hello", []);
    const entry = join(at, "src/main.ts");
    writeFileSync(
        entry,
        `import { CompilationTarget } from "std.sys.info";
export function main(): void { const intel = CompilationTarget.is_x86(); }
`,
    );
    const found = run(at, "check");
    assert.notEqual(found.code, 0);
    assert.match(found.errors, /UNSAFE01.*CompilationTarget\.is_x86/);
    assert.doesNotMatch(found.errors, /LINK10/);
    writeFileSync(
        entry,
        `import { Array as Fixed } from "std.collections.array";
export function main(): void { const name = Fixed.get_type_name(); }
`,
    );
    const missing = run(at, "check");
    assert.notEqual(missing.code, 0);
    assert.match(missing.errors, /LINK10.*Array/);
});

test("the scalar bitcast copies all bits and refuses a result of another width", () => {
    const at = placed("scalar-cast", "test/command/hello", []);
    const entry = join(at, "src/main.ts");
    writeFileSync(
        entry,
        `import { bitcast } from "std.memory";
export function main(): void {
    const one: int8 = -1;
    const two: uint16 = 65535;
    const zero: uint32 = 0x80000000;
    const payload: uint64 = 0x7ff8000000000042;
    if (bitcast<uint8>(one) !== 255 || bitcast<int16>(two) !== -1) throw new Error("sign");
    if (bitcast<uint32>(bitcast<float32>(zero)) !== zero) throw new Error("negative zero");
    if (bitcast<uint64>(bitcast<float64>(payload)) !== payload) throw new Error("payload");
}
`,
    );
    const result = run(at, "build");
    assert.equal(result.code, 0, result.errors);
    for (const options of [["-O0"], ["-O3"], ["-O3", "-D", "ASSERT=none"]]) {
        const app = runBuilt(at, result.out, options);
        assert.equal(app.code, 0, app.errors);
    }
    for (const type of ["float64", "string", "int32 | uint32"]) {
        writeFileSync(
            entry,
            `import { bitcast } from "std.memory";
export function main(): void {
    const value: uint32 = 1;
    const converted = bitcast<${type}>(value);
}
`,
        );
        const invalid = run(at, "build");
        assert.notEqual(invalid.code, 0, type);
        assert.doesNotMatch(invalid.out, /Wrote out/);
    }
});

function slotClient(name) {
    const at = placed(name, "test/command/callbacks", []);
    writeFileSync(
        join(at, "src/store.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({ runtime: "loop.slot", callsThroughResult: "none", types: [{ takes: "any" }],
    fails: true, reenters: true, thread: "program", requires: "nothing" }),
    { make: native({ keeps: false, calls: ["during"], accepts: "passes" }) });
export declare function slot<T>(make: owned<() => T>): Shared<T>;
`,
    );
    return at;
}

test("an executor slot retries its factory and ends its one stored claim after the caller", () => {
    const at = slotClient("slot-owner");
    writeFileSync(
        join(at, "src/main.ts"),
        `import { slot } from "./store";
import { log } from "./edge";
class State {
    readonly n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<State>): void { log(this.n); }
}
function bad(): State { throw new Error("retry"); }
function good(): State { return new State(81); }
function check(): void {
    const first = slot<State>(good);
    const again = slot<State>(bad);
    if (first.value.n !== 81 || again.value.n !== 81) throw new Error("hit");
}
export function main(): void {
    try { slot<State>(bad); } catch (error) { log(1); }
    check();
    log(2);
}
`,
    );
    const app = builtBy(at, memoryCheck());
    assert.equal(app.code, 0, app.errors);
    assert.equal(app.out, "1\n2\n81\n");
});

test("an executor retires every live slot once and reports the last failure", () => {
    const at = slotClient("slot-ends");
    for (const file of ["clock.ts", "clock.mojo", "marks.mojo"]) {
        cpSync(join("test/command/natives/src", file), join(at, "src", file));
    }
    writeFileSync(
        join(at, "src/main.ts"),
        `import { slot } from "./store";
import { log } from "./edge";
import { sleep } from "./clock";
async function pending(text: string): Task<void> {
    try { await sleep(100); } finally { throw new Error(text); }
}
class First {
    @drop end(this: mut<First>): void {
        log(11);
        try { slot<First>(first); } catch (error) { log(12); }
        const t = pending("first end");
    }
}
class Second {
    @drop end(this: mut<Second>): void { log(21); const t = pending("second end"); }
}
class Unused {
    @drop end(this: mut<Unused>): void { log(31); const t = pending("unexpected end"); }
}
function first(): First { return new First(); }
function second(): Second { return new Second(); }
function unused(): Unused { log(32); return new Unused(); }
function prepare(other: boolean): void {
    slot<First>(first);
    slot<Second>(second);
    if (other) slot<Unused>(unused);
}
export function main(): void {
    prepare(false);
    throw new Error("incoming");
}
`,
    );
    const app = builtBy(at);
    assert.equal(app.code, 1, app.errors);
    assert.match(app.out, /^(?:11\n12\n21|21\n11\n12)\n$/);
    assert.match(app.errors, app.out.endsWith("21\n") ? /second end/ : /first end/);
    assert.doesNotMatch(app.errors, /incoming|unexpected end/);
});

test("explicit Mojo files keep their directory, overload and acknowledgement through re-export", () => {
    const at = placed("explicit-mojo", "test/command/hello", []);
    const src = join(at, "src");
    for (const [dir, module] of [
        ["a", "numbers"],
        ["b", "text"],
    ]) {
        mkdirSync(join(src, dir));
        cpSync(join("test/reader/acme", module + ".mojo"), join(src, dir, "unit.mojo"));
    }
    writeFileSync(join(src, "a/public.ts"), 'export { flip as inverted } from "./unit.mojo";\n');
    const entry = join(src, "main.ts");
    const main = `
import { unsafe } from "lang:unsafe";
import { inverted } from "./a/public";
import { flip, half } from "./a/unit.mojo";
import { repeat } from "./b/unit.mojo";
export function main(): void {
    if (unsafe(() => inverted(true))) throw new Error("re-export");
    if (!unsafe(() => flip(false))) throw new Error("direct");
    if (unsafe(() => half(8.0)) !== 4.0) throw new Error("overload");
    if (unsafe(() => repeat("a")) !== "aa") throw new Error("owner");
}
`;
    writeFileSync(entry, main);
    const result = builtBy(at);
    assert.equal(result.code, 0, result.errors);
    for (const dir of ["a", "b"]) {
        assert.ok(existsSync(join(at, "out/mojo/tsonic_sources/p0", dir, "unit.mojo")));
    }
    writeFileSync(entry, main.replace("unsafe(() => inverted(true))", "inverted(true)"));
    const denied = run(at, "check");
    assert.notEqual(denied.code, 0);
    assert.match(denied.errors, /UNSAFE01/);
    writeFileSync(
        entry,
        'import { unsafe } from "lang:unsafe"; import { many } from "./a/unit.mojo";\nexport function main(): void { unsafe(() => many(1)); }\n',
    );
    const missing = run(at, "check");
    assert.notEqual(missing.code, 0);
    assert.match(missing.errors, /variadic|variable number|variadic input|many/i);
    cpSync(entry, join(src, "b/unit.mojo"));
    writeFileSync(entry, main);
    const broken = run(at, "check");
    assert.notEqual(broken.code, 0);
    assert.match(broken.errors, /Mojo cannot read .*b\/unit\.mojo/);
});

test("the reviewed scalar math overloads work on another thread and retain their preconditions", () => {
    const at = placed("math-worker", "test/command/callbacks", []);
    const entry = join(at, "src/main.ts");
    writeFileSync(
        join(at, "src/listener.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "program", requires: "nothing" }),
    { f: native({ keeps: true, calls: ["during", "foreign"], accepts: "native" }) });
export declare function listen(f: owned<() => void>): void;
`,
    );
    const functions = [
        "sqrt",
        "cbrt",
        "exp",
        "log",
        "log2",
        "log10",
        "sin",
        "cos",
        "tan",
        "asin",
        "acos",
        "atan",
        "atan2",
        "sinh",
        "cosh",
        "tanh",
        "acosh",
        "asinh",
        "atanh",
        "expm1",
        "log1p",
    ];
    const check = (module, names, body) => {
        writeFileSync(
            entry,
            `
import { listen } from "./listener";
import { unsafe } from "lang:unsafe";
import { ${names.join(", ")} } from "${module}";
function run(): void {
    ${body}
}
export function main(): void { listen(run); }
`,
        );
        return run(at, "check");
    };
    const calls = functions
        .map(name => `const value_${name} = unsafe(() => ${name}(${name === "atan2" ? "0.5, 1.0" : "1.0"}));`)
        .join("\n");
    for (const module of ["std.math", "std.math.math"]) {
        const accepted = check(module, functions, calls);
        assert.equal(accepted.code, 0, accepted.errors);
    }
    const unacknowledged = check("std.math", ["sqrt"], "const value = sqrt(1.0);");
    assert.match(unacknowledged.errors, /UNSAFE01/);
    const denied = check("std.os", ["isatty"], "const value = unsafe(() => isatty(1));");
    assert.notEqual(denied.code, 0);
    assert.match(denied.errors, /SEND01/);
});

async function compilerSources(at) {
    const sources = await commandSources();
    await onMojo(sources);
    const src = join(at, "src");
    const files = ["strings", "units", "ieee", "bitcast", "core", "bits", "wide"].map(
        name => "frontend/platform/" + name + ".ts",
    );
    for (const path of [...files, "backend/src/platform/format.ts"]) {
        const { text } = sources.get(path);
        assert.doesNotMatch(text, /\bdeclare\s+function\b/, path);
        mkdirSync(dirname(join(src, path)), { recursive: true });
        writeFileSync(join(src, path), text);
    }
    return src;
}

test("the compiler uses ordinary text positions and equal-width casts in Mojo", async () => {
    const at = placed("compiler-operations", "test/command/hello", []);
    const src = await compilerSources(at);
    writeFileSync(
        join(src, "main.ts"),
        `
import { validLabel, unitLength, scalarAt, sliceUnits, findUnits, lastUnits, startsAt } from "./frontend/platform/strings";
import { packFloat, unpackFloat, createFloatCodec } from "./frontend/platform/ieee";
import { concat, decimal, binaryDigits, integerDigits } from "./backend/src/platform/format";
export function main(): void {
    const s = "a😀b😀";
    if (!validLabel(s) || validLabel("") || unitLength(s) !== 10) throw new Error("units");
    if (scalarAt(s, 2) !== null || scalarAt(s, 10) !== null || (scalarAt(s, 1) ?? 0) !== 128512) throw new Error("scalar");
    if (sliceUnits(s, 2, 5) !== null || sliceUnits(s, 1, 4) !== null || sliceUnits(s, 6, 5) !== null) throw new Error("range");
    if ((sliceUnits(s, 5, 10) ?? "") !== "b😀") throw new Error("slice");
    if (!startsAt(s, 2, "") || startsAt(s, 2, "b") || !startsAt(s, 5, "b")) throw new Error("prefix");
    if ((findUnits(s, "b", 3) ?? 0) !== 5 || (lastUnits(s, "😀") ?? 0) !== 6) throw new Error("search");
    if (findUnits(s, "", 0) !== null || lastUnits(s, "") !== null || findUnits(s, "b", 6) !== null) throw new Error("absent");
    let codec = createFloatCodec();
    const single = packFloat(codec, -0.0, true);
    const negative = unpackFloat(codec, single, true);
    const both = packFloat(codec, negative, false);
    if (single.low !== 2147483648 || both.high !== 2147483648 || both.low !== 0) throw new Error("sign");
    const fraction = packFloat(codec, 0.1, false);
    if (fraction.high !== 1069128089 || fraction.low !== 2576980378) throw new Error("words");
    if (binaryDigits(0, 1036831949, true) !== "0.10000000149011612") throw new Error("widen");
    if (binaryDigits(fraction.high, fraction.low, false) !== "0.1") throw new Error("double");
    if (concat("-", decimal(4294967295)) !== "-4294967295") throw new Error("decimal");
    if (integerDigits(4294967295, 4294967295, true) !== "-1") throw new Error("signed");
    if (integerDigits(4294967295, 4294967295, false) !== "18446744073709551615") throw new Error("unsigned");
}
`,
    );
    const result = builtBy(at);
    assert.equal(result.code, 0, result.errors);
});

test("compiler Wide arithmetic preserves signed results across complete words", async () => {
    const at = placed("compiler-wide", "test/command/hello", []);
    const src = await compilerSources(at);
    const cases = [];
    const base = 1n << 32n;
    const divisor = (1n << 95n) + 1n;
    // At shift one the top words agree but the low word of the
    // dividend is smaller. The estimate must be corrected by add-back.
    for (const [a, b] of [
        [0n, 17n],
        [-(base ** 2n), 3n],
        [base ** 2n - 1n, -base],
        [-17n, -13n],
        [divisor * base - 1n, divisor],
        [base ** 7n - base - 1n, base ** 3n + 7n],
        [-(base ** 5n + 73n), base ** 2n + 9n],
        [base ** 3n, -(base ** 2n - 1n)],
    ]) {
        const values = [
            a,
            b,
            a + b,
            a - b,
            a * b,
            a / b,
            a % b,
            a & b,
            a | b,
            a ^ b,
            ~a,
            a >> 37n,
            a << 65n,
            a >> 300n,
            BigInt.asUintN(35, a),
            BigInt.asIntN(33, a),
            BigInt.asUintN(64, a),
        ];
        const width = a === 0n ? 0 : (a < 0n ? -a : a).toString(2).length;
        cases.push(`sample(${JSON.stringify(values.map(String))}, ${width});`);
    }
    writeFileSync(
        join(src, "main.ts"),
        `
import { type Wide, wideWord, wideInteger, wideBits, wideLength, compareWide, appendDigit, addWide, subtractWide,
    multiplyWide, quotientWide, remainderWide, andWide, orWide, xorWide, invertWide, negateWide,
    shiftLeftWide, shiftRightWide, signedWide, unsignedWide, lowWord, truncateWide } from "./frontend/platform/wide";
import { unpackFloat, createFloatCodec } from "./frontend/platform/ieee";
import { NumericBits } from "./frontend/platform/bits";

function num(text: string): Wide {
    let value = wideWord(0);
    for (const c of text) if (c !== 45) appendDigit(value, 10, c - 48);
    if ((text.start.code ?? 0) === 45) return negateWide(value);
    return move(value);
}
function check(a: Wide, b: Wide, op: string): void {
    if (compareWide(a, b) !== 0) throw new Error(op);
}
function truncated(value: float64, text: string): void {
    const result = truncateWide(value);
    if (result === null) throw new Error("absent");
    check(result, num(text), "truncated");
}
function sample(values: string[], width: uint32): void {
    const a = num(values[0]);
    const b = num(values[1]);
    check(addWide(a, b), num(values[2]), "add");
    check(subtractWide(a, b), num(values[3]), "subtract");
    check(multiplyWide(a, b), num(values[4]), "multiply");
    check(quotientWide(a, b), num(values[5]), "quotient");
    check(remainderWide(a, b), num(values[6]), "remainder");
    check(andWide(a, b), num(values[7]), "and");
    check(orWide(a, b), num(values[8]), "or");
    check(xorWide(a, b), num(values[9]), "xor");
    check(invertWide(a), num(values[10]), "invert");
    check(shiftRightWide(a, 37), num(values[11]), "right");
    check(shiftLeftWide(a, 65), num(values[12]), "left");
    check(shiftRightWide(a, 300), num(values[13]), "sign");
    check(unsignedWide(a, 35), num(values[14]), "unsigned");
    check(signedWide(a, 33), num(values[15]), "signed");
    check(wideInteger(wideBits(a)), num(values[16]), "bits");
    if (wideLength(a) !== width) throw new Error("width");
}
export function main(): void {
    ${cases.join("\n")}
    check(signedWide(wideWord(7), 0), wideWord(0), "zero width");
    if (lowWord(negateWide(wideWord(1))) !== 4294967295) throw new Error("low");
    truncated(-3.99, "-3");
    truncated(0.00001, "0");
    truncated(1e100, "${BigInt(1e100)}");
    let codec = createFloatCodec();
    if (truncateWide(unpackFloat(codec, new NumericBits(2146435072, 0), false)) !== null) throw new Error("infinite");
    if (truncateWide(unpackFloat(codec, new NumericBits(2146959360, 0), false)) !== null) throw new Error("nan");
    try { const value = quotientWide(wideWord(1), wideWord(0)); }
    catch (e) { return; }
    throw new Error("zero divisor");
}
`,
    );
    const result = builtBy(at);
    assert.equal(result.code, 0, result.errors);
});

test("the pinned scalar keep call survives both import paths without a user condition", () => {
    const at = placed("scalar-keep", "test/command/hello", []);
    writeFileSync(
        join(at, "src/main.ts"),
        `
import { keep } from "std.benchmark.compiler";
import { keep as again } from "std.benchmark";
export function main(): void {
    const value: uint32 = 127;
    keep(value);
    again(value);
    keep(true);
    keep(float64(3.5));
    if (value !== 127) throw new Error("keep");
}
`,
    );
    const result = builtBy(at);
    assert.equal(result.code, 0, result.errors);
    const text = readFileSync(join(at, "out/mojo/tsonic_program/project/main.mojo"), "utf8");
    assert.match(text, /from std\.benchmark\.compiler import keep/);
    assert.match(text, /keep(?:_\d+)?\(value\)/);
});
