// Link a class even when the application never selects the field.
import assert from "node:assert/strict";
import { cpSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { projectsOf } from "../support/emission.mjs";
import { buildMojo, limited, memoryCheck, scratch } from "../support/build.mjs";
import test from "node:test";
import { builtBy, exporting, placed, run } from "../support/command.mjs";

const greeter = { name: "greeter", version: "0.3.0", tsonic: "test/command/greeter" };

for (const [field, problem] of [
    ["sum: uint32;", null],
    ["private hidden: int32;", null],
    ["sum: int32;", /field Meter\.sum needs Int32 in Mojo, found UInt32/],
    ["absent: uint32;", /struct Meter has no public field absent/],
]) {
    test("a native field declaration with " + field, () => {
        const at = placed(
            "meter " + field.replaceAll(/[^a-z0-9]/g, "_"),
            "test/command/natives",
            [greeter],
            "src/clock.ts",
            text => text.replace("class Meter {", "class Meter {\n    " + field),
        );
        const { code, errors } = run(at, "build");
        assert.equal(code, problem === null ? 0 : 1, errors);
        if (problem !== null) {
            assert.match(errors, /src\/clock\.ts:56:5 MOJO_LINK /);
            assert.match(errors, problem);
        }
    });
}

test("two public roots retain their aliases of one defining function", () => {
    const at = exporting("aliases", { "src/left.ts": ["first"], "src/right.ts": ["second"] });
    writeFileSync(join(at, "src/left.ts"), 'export { twice as first } from "./twice";\n');
    writeFileSync(join(at, "src/right.ts"), 'export { twice as second } from "./twice";\n');
    const { code, errors } = run(at, "build");
    assert.equal(code, 0, errors);
    const manifest = JSON.parse(readFileSync(join(at, "out/mojo/manifest.json"), "utf8"));
    assert.deepEqual(
        manifest.exports.map(row => [row.root, row.name]),
        [
            ["left.ts", "first"],
            ["right.ts", "second"],
        ],
    );
    const [a, b] = manifest.exports;
    assert.equal(a.module, b.module);
    assert.equal(a.symbol, b.symbol);
});

for (const kind of ["record", "dependency", "package"]) {
    test("check and build protect a linked Mojo " + kind, () => {
        const packages = kind === "dependency" ? [greeter] : [];
        const at = placed(
            "input-" + kind,
            kind === "dependency" ? "test/command/natives" : "test/command/hello",
            packages,
        );
        const first = run(at, "build");
        assert.equal(first.code, 0, first.errors);
        const output = join(at, "out/mojo"),
            pixi = join(at, ".pixi/envs/default");
        const original = readFileSync(join(output, "manifest.json"), "utf8");
        if (kind === "record") {
            const file = join(output, "acme.json");
            writeFileSync(file, JSON.stringify({ name: "acme", version: "1.4.2" }));
            symlinkSync(file, join(pixi, "conda-meta/acme.json"));
        } else if (kind === "dependency") {
            const file = join(output, "pixi.toml");
            writeFileSync(file, "[dependencies]\n");
            symlinkSync(file, join(at, "node_modules/greeter/pixi.toml"));
        } else {
            cpSync("test/reader/acme", join(output, "acme"), { recursive: true });
            symlinkSync(join(output, "acme"), join(pixi, "lib/mojo/acme"), "dir");
            writeFileSync(
                join(at, "src/main.ts"),
                'import { unsafe } from "lang:unsafe";\nimport { shout } from "acme.text";\nexport function main(): void { let text = "hi"; unsafe(() => shout(text)); }\n',
            );
        }
        for (const word of ["check", "build"]) {
            const { code, errors } = run(at, word);
            assert.equal(code, 1, errors);
            assert.match(errors, /FILE04 .* is in this folder, and the build uses it/);
            assert.equal(readFileSync(join(output, "manifest.json"), "utf8"), original);
        }
    });
}

// A field that is visible shows the storage of T, so the declaration does not state it.
function visible(text) {
    const hidden = ', types: [{ takes: "any", storage: "stored" }]';
    assert.ok(text.includes(hidden));
    return text.replace(hidden, "");
}

test("a public field uses the arguments of its generic native struct", () => {
    const at = placed("public items", "test/command/types", [], "src/box.ts", text =>
        visible(text).replace("    constructor();\n    push", "    items: T[];\n    constructor();\n    push"),
    );
    const { code, errors } = run(at, "build");
    assert.equal(code, 0, errors);
});

test("a field with the wrong generic argument fails at the declaration", () => {
    const at = placed("wrong items", "test/command/types", [], "src/box.ts", text =>
        visible(text).replace("    constructor();\n    push", "    items: T[][];\n    constructor();\n    push"),
    );
    const { code, errors } = run(at, "build");
    assert.equal(code, 1, errors);
    assert.match(errors, /src\/box\.ts:\d+:5 MOJO_LINK .*items needs List\[List\[/);
});

for (const [name, owner, source, problem] of [
    ["stored", "ImmOrigin", "O", null],
    ["wrong-mode", "MutOrigin", "O", /MOJO_LINK .*View.*ImmOrigin/],
    ["wrong-provider", "ImmOrigin", "P", /MOJO_LINK .*view/],
]) {
    test("native origin " + name, () => {
        const at = placed("native-origin-" + name, "test/command/hello", []);
        writeFileSync(join(at, "src/__init__.mojo"), "");
        writeFileSync(
            join(at, "src/source.mojo"),
            `struct View[O: ${owner}](Movable):
    var n: Int32

    def __init__(out self, n: Int32):
        self.n = n

def view[O: ${owner}, P: ImmOrigin](ref[O] x: Int32, ref[P] y: Int32) -> View[${source}]:
    return View[${source}](x + y)
`,
        );
        writeFileSync(
            join(at, "src/main.ts"),
            `import { View as NativeView, view as nativeView } from "./source.mojo";
import { attr, native } from "lang:attributes";
attr(native({ binds: NativeView, category: "owner", release: "platform" }));
declare class View { private readonly n: borrow<int32>; }
attr(native({ binds: nativeView, thread: "any", requires: "nothing", fails: false, reenters: false }),
    { x: native({ escapes: "result" }), y: native({ escapes: "no" }) });
declare function view(x: int32, y: int32): origins<View, x>;
export function main(): void {
    const x: int32 = 11;
    const y: int32 = 31;
    const held = view(x, y);
}
`,
        );
        const { code, errors } = run(at, "build");
        assert.equal(code, problem === null ? 0 : 1, errors);
        if (problem !== null) {
            assert.match(errors, problem);
        }
    });
}

test("a Mojo caller imports a library by its public function and record aliases", () => {
    const at = placed("public names", "test/command/hello", []);
    const source = [
        "export type Row = { grams: uint32 };",
        "export type Other = Row;",
        "export function weigh(): Row { return { grams: 3 }; }",
    ].join("\n");
    const root = join(at, "out/mojo");
    function build(text, names) {
        const exports = { "src/weights.ts": names };
        writeFileSync(join(at, "tsonic.json"), JSON.stringify({ targets: { mojo: { exports } } }));
        writeFileSync(join(at, "src/weights.ts"), text);
        const { code, errors } = run(at, "build");
        assert.equal(code, 0, errors);
        const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
        const row = manifest.types.find(type => type.name === "Row");
        assert.deepEqual(row.aliases, ["Other"]);
        assert.deepEqual(row.parts, ["grams: uint32"]);
        const entry = manifest.exports.find(value => value.name === "weigh");
        assert.equal(entry.symbol, "weigh");
        assert.equal(row.module, entry.module);
        return entry.module;
    }
    const module = build(source, ["weigh"]);
    writeFileSync(
        join(at, "use.mojo"),
        [
            "from " + module + " import weigh, Row, Other",
            "",
            "def main():",
            "    var first: Row = weigh()",
            "    var second: Other = first^",
            "    print(second.grams)",
        ].join("\n") + "\n",
    );
    function client() {
        const called = limited(join(at, ".pixi/envs/default/bin/mojo"), ["run", "-I", root, "use.mojo"], { cwd: at });
        assert.equal(called.code, 0, called.errors);
        assert.equal(called.out.trim(), "3");
    }
    client();
    const earlier = [
        "class Earlier { weigh(): uint32 { return 6; } }",
        "export function start(): uint32 { const a = new Earlier(); return a.weigh(); }",
        source,
    ].join("\n");
    assert.equal(build(earlier, ["start", "weigh"]), module);
    client();
});

test("a native union arm keeps its provider alignment through a loan and a move", () => {
    const at = placed("aligned arm", "test/command/hello", [], "src/main.ts", () =>
        [
            'import { Meter } from "./meter";',
            "function get(x: Meter | int32): uint32 { if (is<Meter>(x)) return x.total(); return 0; }",
            "function use(x: owned<Meter | int32>): void {",
            '    if (get(x) !== 42) throw new Error("wrong arm");',
            "    if (is<Meter>(x)) { const item = move(x);",
            '        if (item.total() !== 42) throw new Error("wrong move"); }',
            "}",
            "export function main(): void { use(new Meter(42)); }",
        ].join("\n"),
    );
    writeFileSync(
        join(at, "src/meter.ts"),
        `import { attr, native } from "lang:attributes";
import { Meter as nativeMeter } from "./meter.mojo";
attr(native({ binds: nativeMeter, category: "owner", release: "platform" }), {
    constructor: native({ fails: false, requires: "nothing", thread: "program" }),
    total: native({ fails: false, requires: "nothing", thread: "program", receiver: { escapes: "no" } })
});
export declare class Meter { constructor(n: uint32); total(): uint32; }
`,
    );
    writeFileSync(join(at, "src/__init__.mojo"), "");
    writeFileSync(
        join(at, "src/meter.mojo"),
        [
            "@align(64)",
            "struct Meter(Movable):",
            "    var n: UInt32",
            "    def __init__(out self, n: UInt32):",
            "        self.n = n",
            "    def total(self) -> UInt32:",
            "        return self.n if Int(Pointer(to=self)) % 64 == 0 else 0",
            "    def __deinit__(deinit self):",
            '        print("end", self.n)',
        ].join("\n") + "\n",
    );
    const { code, out, errors } = builtBy(at);
    assert.equal(code, 0, errors);
    assert.equal(out, "end 42\n");
});

for (const index of [0, 1]) {
    test("a returned loan names input " + index + " even when both types match", () => {
        const at = placed("origin-" + index, "test/command/hello", []);
        const names = ["first", "second"];
        writeFileSync(
            join(at, "src/main.ts"),
            [
                'import { pick } from "./loans";',
                "export function main(): void {",
                '    const first = "one"; const second = "two";',
                "    const result = pick(first, second);",
                '    if (result === "") throw new Error("empty");',
                "}",
            ].join("\n"),
        );
        writeFileSync(join(at, "src/__init__.mojo"), "");
        writeFileSync(
            join(at, "src/loans.ts"),
            `import { attr, native } from "lang:attributes";
import { pick as nativePick } from "./loans.mojo";
attr(native({ binds: nativePick, fails: false, requires: "nothing", thread: "program" }),
    { ${names[1 - index]}: native({ escapes: "no" }), ${names[index]}: native({ escapes: "result" }) });
export declare function pick(first: string, second: string): borrow<string, ${names[index]}>;
`,
        );
        for (const [i, name] of names.entries()) {
            writeFileSync(
                join(at, "src/loans.mojo"),
                "def pick(first: String, second: String) -> ref[" + name + "] String:\n    return " + name + "\n",
            );
            const { code, errors } = run(at, "check");
            assert.equal(code, i === index ? 0 : 1, errors);
            if (i !== index) {
                assert.match(errors, /src\/main\.ts:4:20 MOJO_LINK .*another pick/);
            }
        }
    });
}

function writeToken(at) {
    writeFileSync(
        join(at, "src/token.ts"),
        `import { attr, native } from "lang:attributes";
import { Copy } from "lang:capabilities";
import { Token as nativeToken, valid as nativeValid } from "./token.mojo";
attr(native({ binds: nativeToken, category: "handle", identity: true }), {
    constructor: native({ fails: false, requires: "nothing", thread: "program" })
});
export declare class Token implements Copy { constructor(); }
attr(native({ binds: nativeValid, fails: false, requires: "nothing", thread: "program" }));
export declare function valid(value: Token): boolean;
`,
    );
    writeFileSync(join(at, "src/__init__.mojo"), "");
    writeFileSync(
        join(at, "src/token.mojo"),
        [
            "struct Token(ImplicitlyCopyable, Identifiable):",
            "    var n: Int",
            "    def __init__(out self):",
            "        self.n = 1",
            "    def __init__(out self, *, copy: Self):",
            "        self.n = copy.n",
            '        print("copy")',
            "    def __is__(self, other: Self) -> Bool:",
            "        return self.n == other.n",
            "    def __deinit__(deinit self):",
            '        print("end")',
            "def valid(value: Token) -> Bool:",
            "    return value.n == 1",
        ].join("\n") + "\n",
    );
}

test("a copied native handle in a nullable union ends on each exit and replacement", () => {
    const at = placed("nullable handles", "test/command/hello", [], "src/main.ts", () =>
        [
            'import { Token, valid } from "./token";',
            "function use(value: Token | null, mode: int32): boolean {",
            "    const held = value;",
            "    if (mode === 1) return held !== null;",
            '    if (mode === 2) throw new Error("early");',
            "    return held !== null && valid(held);",
            "}",
            "class Box {",
            "    value: Token | null;",
            "    constructor(value: Token) { this.value = value; }",
            "    clear(this: mut<Box>): void { this.value = null; }",
            "}",
            "function other(value: Token | int32 | null): boolean {",
            "    const held = value;",
            "    return is<Token>(held) && valid(held);",
            "}",
            "export function main(): void {",
            "    const token = new Token();",
            '    if (!use(token, 0) || !use(token, 1) || use(null, 0)) throw new Error("read");',
            '    try { use(token, 2); throw new Error("missed"); } catch (e) { if (e.message !== "early") throw move(e); }',
            '    if (!other(token) || other(3) || other(null)) throw new Error("variant");',
            "    const unused = new Token();",
            "    let box = new Box(token);",
            "    box.clear();",
            "}",
        ].join("\n"),
    );
    writeToken(at);
    const { code, out, errors } = builtBy(at);
    assert.equal(code, 0, errors);
    const copies = out.match(/^copy$/gm)?.length ?? 0;
    assert.ok(copies >= 5, out);
    assert.equal(out.match(/^end$/gm)?.length, copies + 2, out);
});

test("a proven empty manual arm behind a mutable input can receive an owner", () => {
    const at = placed("empty manual arm", "test/command/hello", [], "src/main.ts", () =>
        [
            'import { drop } from "lang:classes"; import { mut } from "lang:ownership";',
            'import { Arc } from "common:arc"; import { Atomic } from "common:atomic";',
            "class Box {",
            "    flag: Arc<Atomic<boolean>>;",
            "    constructor(flag: Arc<Atomic<boolean>>) { this.flag = flag.clone(); }",
            "    @drop end(this: mut<Box>): void { this.flag.value.store(true); }",
            "}",
            "function give(x: mut<Box | null>, flag: Arc<Atomic<boolean>>): void {",
            "    if (x === null) x = new Box(flag);",
            "}",
            "export function main(): void {",
            "    const flag = new Arc<Atomic<boolean>>(new Atomic<boolean>(false));",
            "    { let x: Box | null = null; give(x, flag); }",
            '    if (!flag.value.load()) throw new Error("lost owner");',
            "}",
        ].join("\n"),
    );
    const { code, errors } = builtBy(at);
    assert.equal(code, 0, errors);
});

test("a closed generic choice initializes its result on the only possible edge", () => {
    const at = placed("known choice", "test/command/hello", [], "src/main.ts", () =>
        [
            'import { Plain } from "lang:capabilities"; import { comptime } from "lang:comptime";',
            "function kind<T extends Plain>(): uint8 {",
            "    const tag: uint8 = comptime(is<T>(uint8(0))) ? 1 : comptime(is<T>(float16(0))) ? 2 : 0;",
            "    return tag;",
            "}",
            "export function main(): void {",
            '    if (kind<uint8>() !== 1 || kind<float16>() !== 2 || kind<int32>() !== 0) throw new Error("wrong tag");',
            "}",
        ].join("\n"),
    );
    const { code, errors } = builtBy(at);
    assert.equal(code, 0, errors);
});

test("generated copy methods, scalar constants and names of input arms survive the self build", () => {
    const at = placed("native names and reads", "test/command/hello", [], "src/main.ts", () =>
        `import { Copy } from "lang:capabilities";

const afterOperation: uint32 = 1;
class Original implements Copy {
    copy: uint32;
    field_copy: uint32;
    constructor(copy: uint32) { this.copy = copy; this.field_copy = copy + 2; }
}
function needsOf(s: string): string | null { return s === "a" ? "b" : null; }
function point(a: uint32, b: uint32, c: uint32): uint32 { return a + b + c; }
function run(x: uint32, first: string | null): uint32 {
    const f = new Original(x);
    const items: uint32[] = [f.field_copy];
    let n = point(f.copy, afterOperation, items[0]);
    let needs = first;
    while (needs !== null) {
        n += 1;
        needs = needsOf(needs);
    }
    return n;
}
export function main(): void {
    if (run(2, "a") !== 9 || run(5, null) !== 13) throw new Error("wrong result");
}
`.trimStart(),
    );
    const { code, errors } = builtBy(at);
    assert.equal(code, 0, errors);
});

test("a weak observer lets the last shared owner end both native handles", () => {
    const at = placed(
        "shared native fields",
        "test/command/hello",
        [],
        "src/main.ts",
        () => `import { Arc } from "common:arc";
import { Token } from "./token";
class Port {
    readonly handle: Token;
    constructor(handle: owned<Token>) { this.handle = move(handle); }
}
class Channel {
    readonly port1: Port;
    readonly port2: Port;
    constructor() {
        this.port1 = new Port(new Token());
        this.port2 = new Port(new Token());
    }
}
export function main(): void {
    const owner = new Arc<Channel>(new Channel());
    const peer = owner.downgrade();
}
`,
    );
    writeToken(at);
    const { code, out, errors } = builtBy(at);
    assert.equal(code, 0, errors);
    assert.equal(out.match(/^end$/gm)?.length, 2, out);
});

const incomingOnly = `
export function apply(f: owned<(n: int32) => int32>): int32 { return f(3); }
interface I { read(): int32; }
export function read(i: owned<I>): int32 { return i.read(); }
`;

// Each local alternative owns an incoming value of the same type. The box and closure need release steps.
const localSuppliers = `
class Box implements I {
    inner: I;
    constructor(x: owned<I>) { this.inner = move(x); }
    read(): int32 { return this.inner.read() + 10; }
}
export function nested(i: owned<I>): int32 { return read(new Box(move(i))); }
export function local(f: owned<(n: int32) => int32>): int32 {
    return apply(move((n: int32): int32 => f(n) + 10));
}
`;

function nativeClient(module, fn, mixed) {
    return `from tsonic_runtime.object import known, newobject, takeobject
from tsonic_runtime.fault import Failure
from tsonic_types import ${fn}, Native${fn}
from ${module} import apply, \`read\` as ask, I, NativeI${mixed ? ", local, nested" : ""}

comptime Context = Pointer[NoneType, ImmUntrackedOrigin]

def increment(at: Context, n: Int32) raises Failure -> Int32:
    if known[Int](at)[] == 1:
        raise Failure("call", "client")
    return n + 1

def answer(at: Context) raises Failure -> Int32:
    return increment(at, 3)

def finish(at: Context) raises Failure:
    var mode = takeobject[Int](at)
    print("end", mode)
    if mode == 2:
        raise Failure("release", "client")

def main():
    for mode in range(3):
        var f = Native${fn}(newobject(mode), increment, finish)
        try:
            print(apply(${fn}(0xffffffff, newobject(f^))))
        except failure:
            print(failure.text)
        var i = NativeI(newobject(mode), answer, finish)
        try:
            print(ask(I(0xffffffff, newobject(i^))))
        except failure:
            print(failure.text)
${
    mixed
        ? `        try:
            print(local(${fn}(0xffffffff, newobject(Native${fn}(newobject(mode), increment, finish)))))
        except failure:
            print(failure.text)
        try:
            print(nested(I(0xffffffff, newobject(NativeI(newobject(mode), answer, finish)))))
        except failure:
            print(failure.text)
`
        : ""
}
`;
}

for (const mixed of [false, true]) {
    test("native suppliers end once " + (mixed ? "beside local alternatives" : "without local alternatives"), () => {
        const source = incomingOnly + (mixed ? localSuppliers : "");
        const accepted = mixed ? ["apply", "read", "nested", "local"] : ["apply", "read"];
        const {
            projects: [project],
        } = projectsOf({ source, library: true, accepted });
        const folder = scratch("native-suppliers");
        for (const { path, text } of project.files) {
            const file = join(folder, path);
            mkdirSync(dirname(file), { recursive: true });
            writeFileSync(file, text);
        }
        const types = readFileSync(join(folder, "tsonic_types.mojo"), "utf8");
        const [, fn] = types.match(/struct Native(Callable)\b/);
        const main = join(folder, "main.mojo");
        writeFileSync(main, nativeClient(project.manifest.exports[0].module, fn, mixed));
        const expected = ["4", "call", "release"].flatMap((result, mode) =>
            accepted.flatMap((_, i) => ["end " + mode, i >= 2 && mode === 0 ? "14" : result]),
        );
        for (const check of [{ flags: ["-O3"] }, memoryCheck()]) {
            const executable = buildMojo(main, ["-I", folder, "-I", "dist/mojo", ...check.flags]);
            const result = limited(executable, [], {}, check);
            assert.equal(result.code, 0, result.errors);
            assert.deepEqual(result.out.trim().split("\n"), expected);
        }
    });
}

test("a purely local function type has no native record or number test", () => {
    const source =
        incomingOnly.replace("export function apply", "function apply").split("interface I")[0] +
        "export function run(): int32 { return apply((n: int32): int32 => n + 1); }";
    const {
        projects: [project],
    } = projectsOf({ source, library: true, accepted: ["run"] });
    const types = project.files.find(file => file.path === "tsonic_types.mojo").text;
    assert.match(types, /struct Callable\b/);
    assert.doesNotMatch(types, /NativeCallable|self\.code ==/);
});
