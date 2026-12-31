// Descriptions of Mojo packages: every form, what is left out, and the functions of `libraries/standard` at their limits.
import assert from "node:assert/strict";
import { cpSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { contentOf, documentation } from "../../reader/tool.mjs";
import { limited } from "../support/build.mjs";
import { builtBy, command, placed, run } from "../support/command.mjs";

const acme = { name: "acme", version: "1.4.2", mojo: "test/reader/acme" };

// The third build belongs to a user who removes the checks of Mojo. The list has to hold there too.
for (const options of [["-O0"], ["-O3"], ["-O3", "-D", "ASSERT=none"]]) {
    test("each form, errors with their text, and the standard list with " + options.join(" "), () => {
        const { code, errors } = builtBy(placed("forms" + options.join(""), "test/reader/forms", [acme]), options);
        assert.equal(code, 0, errors);
    });
}

function findings(name, text) {
    const at = placed(name, "test/reader/forms", [acme]);
    writeFileSync(join(at, "src/main.ts"), text);
    const { code, errors } = run(at, "check");
    assert.equal(code, 1, errors);
    return errors;
}

test("a call that nobody states to be safe needs `unsafe`", () => {
    const text = findings(
        "condition",
        'import { flip } from "acme.numbers";\nexport function main(): void { flip(true); }\n',
    );
    assert.match(text, /UNSAFE01/);
});

test("what is left out has its reason", () => {
    for (const [name, call, reason] of [
        ["many", "many(1)", /any number of inputs/],
        ["called", "called(1)", /type parameters|no form/],
        ["Box", "Box()", /it is a struct/],
    ]) {
        assert.match(
            findings(
                "without " + name,
                `import { ${name} } from "acme.numbers";\nexport function main(): void { ${call}; }\n`,
            ),
            reason,
        );
    }
});

// Ask for every function, including the ones whose signatures the reader must reject.
test("the frontend accepts every declaration of `std`", context => {
    const at = placed("std", "test/reader/forms", []);
    const doc = documentation(at, join(at, ".pixi/envs/default/lib/mojo/std.mojoc"), "");
    const modules = new Map();
    function collect(row, prefix) {
        const path = row.name === "__init__" ? prefix : [prefix, row.name].filter(Boolean).join(".");
        for (const fn of row.functions ?? []) {
            if (!modules.has(path)) {
                modules.set(path, new Set());
            }
            modules.get(path).add(fn.name);
        }
        for (const child of [...(row.modules ?? []), ...(row.packages ?? [])]) {
            collect(child, path);
        }
    }
    collect(JSON.parse(doc).decl, "");
    const lines = [],
        spellings = new Map();
    for (const [module, names] of modules) {
        let line = "import { ";
        for (const name of names) {
            if (line !== "import { ") {
                line += ", ";
            }
            spellings.set(`${lines.length + 1}:${line.length + 1}`, name);
            line += name + " as fn" + spellings.size;
        }
        lines.push(line + ' } from "' + module + '";');
    }
    assert.ok(modules.get("std.algorithm.backend.unswitch")?.has("unswitch"));
    lines.push("export function main(): void {}");
    writeFileSync(join(at, "src/main.ts"), lines.join("\n"));
    const { code, errors } = run(at, "check", "--diagnostics", String(spellings.size + 1));
    assert.equal(code, 1, errors);
    const omitted = new Set();
    for (const line of errors.trimEnd().split("\n")) {
        const match = /^src\/main\.ts:(\d+:\d+) LINK10 "([^"]+)" /.exec(line);
        assert.ok(match, line);
        assert.equal(spellings.get(match[1]), match[2], line);
        assert.ok(!omitted.has(match[1]), line);
        omitted.add(match[1]);
    }
    assert.ok(omitted.size > 0 && omitted.size < spellings.size);
    context.diagnostic(`${spellings.size} names in ${modules.size} modules, ${omitted.size} omissions`);
});

test("the manifest lists each described package once with its content", () => {
    const at = placed("identities", "test/reader/forms", [acme]);
    const { code, errors } = run(at, "build");
    assert.equal(code, 0, errors);
    const manifest = JSON.parse(readFileSync(join(at, "out/mojo/manifest.json"), "utf8"));
    const lib = join(at, ".pixi/envs/default/lib/mojo");
    const packages = manifest.packages.toSorted((a, b) => (a.name < b.name ? -1 : 1));
    assert.deepEqual(packages, [
        { name: "acme", version: "1.4.2", content: contentOf(join(lib, "acme")) },
        { name: "std", version: "1.3.0", content: contentOf(join(lib, "std.mojoc")) },
    ]);
    assert.match(manifest.program, /^tsonic-mojo \d+\.\d+\.\d+/);
});

test("a native write is visible when the call fails", () => {
    const at = placed("write-on-failure", "test/reader/forms", [acme]);
    writeFileSync(
        join(at, ".pixi/envs/default/lib/mojo/acme/change.mojo"),
        ["def change(mut text: String) raises:", '    text += "!"', '    raise Error("changed")'].join("\n"),
    );
    writeFileSync(
        join(at, "src/main.ts"),
        [
            'import { unsafe } from "lang:unsafe";',
            'import { change } from "acme.change";',
            "export function main(): void {",
            '    let value = "first";',
            "    try { unsafe(() => change(value)); }",
            '    catch (e) { if (e.message === "changed" && value === "first!") return; }',
            "    throw new Error(value);",
            "}",
        ].join("\n"),
    );
    const { code, errors } = builtBy(at);
    assert.equal(code, 0, errors);
});

// Only the producer of the document of `acme` is replaced. The libraries that every program loads keep the real tool.
// The command still finds the package, reads its records, describes the requested modules, checks the declarations
// and displays the findings.
function replaceTool(at, answer) {
    const bin = join(at, ".pixi/envs/default/bin/mojo");
    const real = bin + "-real";
    renameSync(bin, real);
    writeFileSync(
        bin,
        [
            "#!/bin/sh",
            'case "$1 $*" in',
            '--version*) echo "Mojo 1.3.0";;',
            `doc*/acme*) ${answer};;`,
            `doc*) exec ${JSON.stringify(real)} "$@";;`,
            "*) exit 1;;",
            "esac",
            "",
        ].join("\n"),
        { mode: 0o755 },
    );
}

function recorded(name, doc, source) {
    const at = placed("doc-" + name, "test/reader/forms", [acme]);
    replaceTool(at, "cat answer.json");
    writeFileSync(join(at, "answer.json"), typeof doc === "string" ? doc : JSON.stringify({ decl: doc }));
    writeFileSync(join(at, "src/main.ts"), source);
    return run(at, "check");
}

function signature(name, row = {}) {
    return { name, overloads: [{ signature: "def " + name + "()", ...row }] };
}

function use(name, value = "", module = "acme") {
    return (
        "import { " +
        name +
        ' } from "' +
        module +
        '";\nimport { unsafe } from "lang:unsafe";\nexport function main(): void { unsafe(() => ' +
        name +
        "(" +
        value +
        ")); }\n"
    );
}

function input(type, fields = {}) {
    return { name: "value", type, convention: "imm", passingKind: "pos", ...fields };
}

const moduleOf = (functions, name = "acme") => ({ name, kind: "module", functions });
const vector = [
    { name: "dtype", type: "DType", passingKind: "inferred" },
    { name: "size", type: "SIMDLength", passingKind: "inferred" },
];

test("the imported name can be absent, in a missing module or in two children", () => {
    const child = name => moduleOf([signature("choose")], name);
    const tree = { name: "acme", modules: [child("left"), child("right")] };
    for (const [name, source, reason] of [
        ["absent", use("absent"), /absent/],
        ["missing", use("choose", "", "acme.other"), /has no module acme.other/],
        ["ambiguous", use("choose"), /several modules of the package have it/],
    ]) {
        const { code, errors } = recorded(name, tree, source);
        assert.equal(code, 1, errors);
        assert.match(errors, reason);
    }
});

test("descriptions distinguish defaulted keywords, no result and nested element types", () => {
    const doc = moduleOf([
        signature("take", {
            args: [
                input("List[Optional[Int32]]"),
                input("Bool", { name: "other", passingKind: "kw", default: "True" }),
            ],
            returns: { type: "NoneType" },
        }),
        signature("triple", { args: [input("Array[Int32, Int(3)]")], returns: { type: "Int32" } }),
        signature("done", { returns: null, parameters: false, description: 1 }),
        null,
    ]);
    doc.traits = [false];
    const { code, errors } = recorded(
        "accepted",
        doc,
        [
            'import { unsafe } from "lang:unsafe";',
            'import { take, triple, done } from "acme";',
            "export function main(): void {",
            "    const items: (int32 | null)[] = [1, null];",
            "    unsafe(() => take(items));",
            "    const three: int32[3] = [3, 4, 5];",
            "    unsafe(() => triple(three));",
            "    unsafe(() => done());",
            "}",
        ].join("\n"),
    );
    assert.equal(code, 0, errors);
});

for (const [name, row, reason] of [
    ["waiting", { async: true }, /asynchronous/],
    ["named", { args: [input("Bool", { passingKind: "kw" })] }, /has to be named/],
    ["condition", { signature: "def test() where dtype.is_signed()", parameters: vector }, /condition dtype.is_signed/],
    ["foreign", { args: [input("Int", { convention: "mut" })] }, /no form/],
    ["passing", { args: [input("String", { convention: "ref" })] }, /input is ref/],
    ["inside", { args: [input("List[Int]")] }, /no form/],
    ["twice", { args: [input("Optional[Optional[Bool]]")] }, /no form/],
    ["arrow", { args: [input("def(Int32) -> Bool")] }, /no form/],
    ["empty", { returns: { type: "List[]" } }, /no form/],
    ["open", { returns: { type: "List[Bool" } }, /no form/],
    ["tail", { returns: { type: "List[Bool]?" } }, /no form/],
    ["result", { returns: { type: "Custom" } }, /no form/],
]) {
    test("an omitted declaration explains " + name, () => {
        const { code, errors } = recorded(name, moduleOf([signature("test", row)]), use("test", row.args ? "1" : ""));
        assert.equal(code, 1, errors);
        assert.match(errors, reason);
    });
}

test("identical omitted overloads retain distinct identities", () => {
    const row = signature("test", { async: true });
    row.overloads.push({ ...row.overloads[0] }, { ...row.overloads[0] });
    const { code, errors } = recorded("duplicate", moduleOf([row]), use("test"));
    assert.equal(code, 1, errors);
    assert.match(errors.trim(), /^src\/main\.ts:1:10 LINK10 "test" .*asynchronous.*$/);
});

function dualImports(first, second) {
    return [
        'import { ping } from "' + first + '";',
        'import { ping as other } from "' + second + '";',
        'import { unsafe } from "lang:unsafe";',
        "export function main(): void { unsafe(() => ping()); unsafe(() => other()); }",
    ].join("\n");
}

for (const [first, second] of [
    ["acme", "acme.child"],
    ["acme.child", "acme"],
]) {
    test("one defining function through parent and child starting at " + first, () => {
        const doc = { name: "acme", modules: [moduleOf([signature("ping")], "child")] };
        const { code, errors } = recorded("forward-" + first, doc, dualImports(first, second));
        assert.equal(code, 0, errors);
    });
}

test("both imports keep the first package documentation failure", () => {
    const at = placed("failed-doc", "test/reader/forms", [acme]);
    writeFileSync(join(at, "src/main.ts"), dualImports("acme", "acme.child"));
    replaceTool(at, 'echo call >>calls; echo "first-error-$(wc -l <calls | tr -d " ")" >&2; exit 1');
    const { code, errors } = run(at, "check");
    assert.equal(code, 1, errors);
    assert.equal(readFileSync(join(at, "calls"), "utf8"), "call\n");
    assert.equal(errors.match(/LINK07 .*first-error-1/g)?.length, 2, errors);
});

test("each native file that is missing is named at its import, also without a call", () => {
    const at = placed("native-order", "test/command/hello", []);
    for (const name of ["first", "second"]) {
        writeFileSync(
            join(at, "src", name + ".ts"),
            `import { attr, native } from "lang:attributes";
import { ${name} as nativeCall } from "./${name}.mojo";
attr(native({ binds: nativeCall, fails: false, requires: "nothing", thread: "program" }));
export declare function ${name}(): void;
`,
        );
    }
    for (const names of [[], ["second", "first"]]) {
        writeFileSync(
            join(at, "src/main.ts"),
            [
                'import { first } from "./first";',
                'import { second } from "./second";',
                "export function main(): void {",
                ...names.map(name => "    " + name + "();"),
                "}",
            ].join("\n"),
        );
        for (const word of ["check", "build"]) {
            const { code, errors } = run(at, word);
            assert.equal(code, 1, errors);
            assert.equal(errors.match(/LINK07/g)?.length, 2, errors);
            assert.match(errors, /^src\/first\.ts:2:37 LINK07 .*src\/first\.mojo/m);
            assert.match(errors, /^src\/second\.ts:2:38 LINK07 .*src\/second\.mojo/m);
        }
    }
});

test("the reader decodes documentation escapes before displaying the unsafe condition", () => {
    const text = JSON.stringify({ decl: moduleOf([signature("explain", { summary: "Safety: words" })]) }).replace(
        "words",
        "a\\u0042\\u00cA\\uD83D\\ude04\\b\\f\\rZ\\r\\nY\\nX",
    );
    const { code, errors } = recorded("escapes", text, use("explain").replace("unsafe(() => explain())", "explain()"));
    assert.equal(code, 1, errors);
    assert.match(errors, /aBÊ😄/);
    // Lines are joined. A control character inside of a line is shown and never written.
    assert.ok(errors.includes("aBÊ😄\\u{8}\\u{c}\\rZ Y X"), JSON.stringify(errors));
});

for (const [name, text, reason] of [
    ["escape", '{"a":"\\u0xyz"}', /wrong escape/],
    ["cut", '{"a":"unfinished', /ends too early/],
    ["colon", '{"a" 1}', /no JSON/],
    ["key", "{0:true}", /field is a text/],
    ["object", "[]", /no object/],
]) {
    test("invalid tool output reports the faulty package and reason for " + name, () => {
        const { code, errors } = recorded("invalid-" + name, text, use("run"));
        assert.equal(code, 1, errors);
        assert.match(errors, /Mojo cannot read .*acme/);
        assert.match(errors, reason);
    });
}

test("a native Mojo source package without a pixi record keeps its unversioned name", () => {
    const at = placed("unversioned", "test/reader/forms", []);
    const root = join(at, ".pixi/envs/default");
    cpSync(acme.mojo, join(root, "lib/mojo/acme"), { recursive: true });
    writeFileSync(join(root, "conda-meta/history"), "not a record");
    writeFileSync(join(at, "src/main.ts"), use("flip", "true", "acme.numbers"));
    const { code, errors } = run(at, "build");
    assert.equal(code, 0, errors);
    const manifest = JSON.parse(readFileSync(join(at, "out/mojo/manifest.json"), "utf8"));
    assert.deepEqual(
        manifest.packages.filter(row => row.name !== "std").map(row => [row.name, row.version]),
        [["acme", ""]],
    );
});

function nativeInput(name, declaration, body, source) {
    const at = placed("native-" + name, "test/command/callbacks", []);
    const put = (path, text) => writeFileSync(join(at, "src", path), text + "\n");
    put(
        "edge.ts",
        `import { attr, native } from "lang:attributes";
import { check as nativeCheck } from "./edge.mojo";
attr(native({ binds: nativeCheck, fails: false, thread: "program", requires: "nothing" }),
    { value: native({ escapes: "no" }) });
export declare function check(value: ${declaration}): void;`,
    );
    put("edge.mojo", body);
    put("main.ts", 'import { check } from "./edge";\nexport function main(): void { ' + source + " }");
    return at;
}

for (const [name, declaration, implementation, call, reason, finding = "MOJO_LINK"] of [
    ["element", "int32[]", "value: List[Int64]", "check([1]);", /another check/],
    // The native function changes an input that the declaration only reads.
    [
        "state",
        "int32[]",
        "mut extra: Int32, value: List[Int32]",
        "check([1]);",
        /edge\.ts:3:22 EXTERNAL02/,
        "EXTERNAL02",
    ],
    ["record", "{ x: int32 }", "value: Int32", "check({ x: 1 });", /one of its types has no form/],
    [
        "origin",
        "Slice<int32>",
        "value: MutSpan[Int32, MutUnsafeAnyOrigin]",
        "const xs: int32[] = [1]; check(xs);",
        /another check/,
    ],
]) {
    test("the native input rejects a mismatched " + name, () => {
        const at = nativeInput(name, declaration, "def check(" + implementation + "):\n    pass", call);
        const { code, errors } = run(at, "check");
        assert.equal(code, 1, errors);
        assert.ok(errors.includes(finding), errors);
        assert.match(errors, reason);
    });
}

for (const [name, form] of [
    ["inferred", "_"],
    ["explicit", "ImmUnsafeAnyOrigin"],
]) {
    test("a read slice matches an immutable span with " + name + " origin", () => {
        const at = nativeInput(
            "span-" + name,
            "Slice<int32>",
            "def check(value: ImmSpan[Int32, " + form + "]):\n    print(value[0])",
            "const xs: int32[] = [3]; check(xs);",
        );
        const { code, out, errors } = builtBy(at);
        assert.equal(code, 0, errors);
        assert.equal(out, "3\n");
    });
}

test("an immutable reference implements a read input", () => {
    const at = nativeInput("ref", "string", "def check(ref value: String):\n    print(value)", 'check("yes");');
    const { code, errors } = run(at, "build");
    assert.equal(code, 0, errors);
});

test("a callback can refine a trait in the root of its native package", () => {
    const at = placed("root-trait", "test/command/callbacks", [], "src/edge.mojo", text =>
        text.replace("from .ticks import Tick", "from . import Tick"),
    );
    cpSync("test/command/callbacks/src/ticks.mojo", join(at, "src/__init__.mojo"));
    const { code, errors } = run(at, "build");
    assert.equal(code, 0, errors);
});

const greeter = { name: "greeter", version: "0.3.0", tsonic: "test/command/greeter" };
for (const [name, from, to, reason] of [
    ["receiver", "def total(self)", "def total(mut self)", /another total/],
    [
        "result convention",
        "def parse(text: String) raises -> Int32:\n    return Int32(atol(text))",
        "def parse(text: String) -> ref[text] String:\n    return text",
        /another parse/,
    ],
    [
        "result",
        "def largest() -> UInt32:\n        return UInt32.max",
        "def largest() -> UInt64:\n        return UInt64.max",
        /another largest/,
    ],
]) {
    test("a native declaration must match its " + name, () => {
        const at = placed("native-decl-" + name, "test/command/natives", [greeter], "src/clock.mojo", text =>
            text.replace(from, to),
        );
        const { code, errors } = run(at, "check");
        assert.equal(code, 1, errors);
        assert.match(errors, reason);
    });
}

test("a method can consume another instance of Self", () => {
    const at = placed("consumed", "test/command/natives", [greeter], "src/clock.mojo", text =>
        text.replace(
            "    def total(",
            "    def accept(self, deinit value: Self):\n        _ = value^\n\n    def total(",
        ),
    );
    const file = name => join(at, "src", name);
    writeFileSync(
        file("clock.ts"),
        `import { attr, native } from "lang:attributes";
import { Meter as nativeMeter } from "./clock.mojo";
attr(native({ binds: nativeMeter, category: "owner", release: "platform" }), {
    constructor: native({ fails: false, requires: "nothing", thread: "program" }),
    accept: native({ fails: false, requires: "nothing", thread: "program", receiver: { escapes: "no" } })
});
export declare class Meter {
    constructor(start: uint32);
    accept(value: owned<Meter>): void;
}
`,
    );
    writeFileSync(
        file("main.ts"),
        'import { Meter } from "./clock"; export function main(): void { const m = new Meter(2); m.accept(new Meter(3)); }',
    );
    const { code, errors } = run(at, "build");
    assert.equal(code, 0, errors);
});

test("a program without a pixi environment names the missing search path", () => {
    const at = placed("no-pixi", "test/reader/forms", []);
    rmSync(join(at, ".pixi"), { recursive: true });
    writeFileSync(
        join(at, "src/main.ts"),
        'import { unsafe } from "lang:unsafe"; import { flip } from "acme.numbers"; export function main(): void { unsafe(() => flip(true)); }',
    );
    const path = dirname(process.env.TSONIC_MOJO ?? "mojo");
    const options = { cwd: at, env: { ...process.env, PATH: path + ":" + process.env.PATH } };
    const { code, errors } = limited(command[0], [...command.slice(1), "check"], options);
    assert.equal(code, 1, errors);
    assert.match(errors, /There is no environment of pixi here/);
});

test("a tool with no version number cannot supply a description", () => {
    const at = placed("versionless", "test/command/hello", []);
    writeFileSync(join(at, ".pixi/envs/default/bin/mojo"), "#!/bin/sh\necho unknown\n");
    const { code, errors } = run(at, "check");
    assert.equal(code, 1, errors);
    assert.match(errors, /MOJO_VERSION.*There is no Mojo/);
});

for (const [name, parameters, type] of [
    ["write", "", "Span[Int32, MutUnsafeAnyOrigin]"],
    ["alias", "", "MutSpan[Int32, _]"],
    ["fixed", "", "Span[Int32, ImmStaticOrigin]"],
    ["mutable", "[o: MutOrigin, //]", "Span[Int32, o]"],
]) {
    test("an imported span cannot supply a read overload with origin " + name, () => {
        const at = placed("origin-" + name, "test/reader/forms", [acme]);
        const body = name === "fixed" ? "print(value[0])" : "value[0] = 7";
        writeFileSync(
            join(at, ".pixi/envs/default/lib/mojo/acme/change.mojo"),
            "def change" + parameters + "(value: " + type + "):\n    " + body + "\n",
        );
        writeFileSync(
            join(at, "src/main.ts"),
            [
                'import { unsafe } from "lang:unsafe";',
                'import { change } from "acme.change";',
                "export function main(): void {",
                "    const xs: int32[] = [3];",
                "    unsafe(() => change(xs));",
                '    if (xs[0] !== 3) throw new Error("read input changed");',
                "}",
            ].join("\n"),
        );
        const { code, errors } = run(at, "check");
        assert.equal(code, 1, errors);
        assert.match(errors, /no form in Tsonic/);
    });
}

test("a package accepts read spans with inferred, declared and explicit origins", () => {
    const at = placed("origin-read", "test/reader/forms", [acme]);
    writeFileSync(
        join(at, ".pixi/envs/default/lib/mojo/acme/read.mojo"),
        [
            "def inferred(value: Span[Int32, _]):",
            "    print(value[0])",
            "def declared[o: ImmOrigin, //](value: Span[Int32, o]):",
            "    print(value[0])",
            "def explicit(value: ImmSpan[Int32, ImmUnsafeAnyOrigin]):",
            "    print(value[0])",
        ].join("\n"),
    );
    writeFileSync(
        join(at, "src/main.ts"),
        [
            'import { unsafe } from "lang:unsafe";',
            'import { declared, explicit, inferred } from "acme.read";',
            "export function main(): void {",
            "    const xs: int32[] = [3];",
            "    unsafe(() => inferred(xs));",
            "    unsafe(() => declared(xs));",
            "    unsafe(() => explicit(xs));",
            "}",
        ].join("\n"),
    );
    const { code, out, errors } = builtBy(at);
    assert.equal(code, 0, errors);
    assert.equal(out, "3\n3\n3\n");
});

test("a span with an extra argument is no standard read span", () => {
    const doc = moduleOf([signature("extra", { args: [input("Span[Int32, ImmUnsafeAnyOrigin, 0]")] })]);
    const { code, errors } = recorded("extra", doc, use("extra", "[1]"));
    assert.equal(code, 1, errors);
    assert.match(errors, /no form in Tsonic/);
});

// Tsonic sources come from npm. The reached source packages can require native Pixi dependencies.
function requirements(name, packages = [greeter]) {
    const at = placed(name, "test/command/natives", packages);
    const library = join(at, "node_modules/greeter");
    const records = join(at, ".pixi/envs/default/conda-meta");
    const record = (name, version) =>
        writeFileSync(join(records, name + "-" + version + "-0.json"), JSON.stringify({ name, version, depends: [] }));
    const need = text => writeFileSync(join(library, "pixi.toml"), "[dependencies]\n" + text);
    return { at, record, need };
}

test("all unsatisfied native requirements of a reached source package give one ordered command", () => {
    const { at, record, need } = requirements("native-requirements");
    need(`openssl = ">=3.5,<4"
icu = '>=74,<100'
zlib = "*"
libxml = "==2.9"
`);
    record("openssl", "3.4.9");
    record("zlib", "1.3");
    record("libxml", "2.9.0");
    const { code, errors } = run(at, "check");
    assert.equal(code, 1, errors);
    assert.equal(errors.match(/MOJO_DEPENDENCY/g)?.length, 1, errors);
    assert.match(errors, /tsonic\.json[^\n]*MOJO_DEPENDENCY/);
    assert.ok(
        errors
            .trim()
            .endsWith(
                "Native requirements: https://tsonic.org/handbook/mojo/build/\n" +
                    'Run pixi add "openssl>=3.5,<4" "icu>=74,<100"',
            ),
        errors,
    );
});

test("native versions compare components numerically and only reached libraries contribute", () => {
    const other = { name: "other", version: "1.0.0", tsonic: "test/command/other" };
    const { at, record, need } = requirements("satisfied-native", [greeter, other]);
    need('openssl = ">=3.5,<4"\nicu = "=74.1"\n');
    record("openssl", "3.10.0");
    record("icu", "74.1.0");
    writeFileSync(join(at, "node_modules/other/pixi.toml"), '[dependencies]\nunreached = "*"\n');
    const { code, errors } = run(at, "check");
    assert.equal(code, 0, errors);
});

test("an unsupported native range identifies the package file and line", () => {
    const { at, need } = requirements("unsupported-range");
    need('openssl = "^3.5"\n');
    const { code, errors } = run(at, "check");
    assert.equal(code, 1, errors);
    assert.match(errors, /greeter[/\\]pixi\.toml:2\b/);
});

test("only providers of the current target participate in a Tsonic import", () => {
    const alternate = { ...greeter, name: "@example/greeter-js" };
    const { at } = requirements("other-target", [alternate, greeter]);
    writeFileSync(
        join(at, "node_modules/@example/greeter-js/tsonic.json"),
        JSON.stringify({ name: "greeter", targets: ["js"] }),
    );
    const { code, errors } = run(at, "check");
    assert.equal(code, 0, errors);
});
