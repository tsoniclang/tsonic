// The command as `tsonic-js` builds it: small packages are checked and built, and the line that it prints builds the program.
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { commandSources, onMojo } from "../../build/command-package.mjs";
import { entryTests } from "./entry.mjs";
import { limited, limitedAsync, memoryCheck } from "../support/build.mjs";
import { environment } from "../support/environment.mjs";
import { runClient } from "../support/client.mjs";
import {
    builtBy,
    echo,
    echoApplication,
    exporting,
    folder,
    placed,
    run,
    runBuilt,
    sharedSymbols,
} from "../support/command.mjs";
console.log("Command memory check", memoryCheck().name);
const greeter = { name: "greeter", version: "0.3.0", tsonic: "test/command/greeter" };
const other = { name: "other", version: "1.0.0", tsonic: "test/command/other" };
test("an installed client finds Mojo and its standard library on PATH alone", () => {
    const at = join(folder, "path-only");
    const PATH = process.env.TSONIC_MOJO ? dirname(process.env.TSONIC_MOJO) : process.env.PATH;
    const lib = environment(at, [], { env: { PATH } });
    assert.ok(existsSync(join(lib, "std.mojoc")));
    assert.equal(limited(join(at, ".pixi/envs/default/bin/mojo"), ["--version"]).code, 0);
});
test("a package is checked, built, and the printed line builds its program", () => {
    const at = placed("hello", "test/command/hello", []);
    assert.equal(run(at, "check").code, 0);
    assert.equal(existsSync(join(at, "out")), false);
    const { code, errors } = builtBy(at);
    assert.equal(code, 0, errors);
    const manifest = JSON.parse(readFileSync(join(at, "out/mojo/manifest.json"), "utf8"));
    assert.equal(manifest.start, "start.mojo");
    assert.equal(Object.hasOwn(manifest, "options"), false);
    assert.ok(manifest.files.includes("start.mojo"));
    const source = "dist/mojo/tsonic_runtime",
        output = join(at, "out/mojo/tsonic_runtime");
    assert.deepEqual(readdirSync(output).sort(), readdirSync(source).sort());
    for (const name of readdirSync(source)) {
        if (name !== "fault.mojo") {
            assert.deepEqual(readFileSync(join(output, name)), readFileSync(join(source, name)), name);
        }
    }
    const fault = readFileSync(join(output, "fault.mojo"), "utf8");
    assert.match(fault, /import Problem\b/);
    assert.match(fault, /return problem\(/);
    assert.equal(manifest.files.filter(name => name === "tsonic_runtime/fault.mojo").length, 1);
});

test("only the active system needs a native name", () => {
    const at = placed("system-choice", "test/command/hello", []);
    writeFileSync(
        join(at, "src/platform.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({ runtime: "target.linux", fails: false, reenters: false, thread: "any", requires: "nothing" }));
export declare function linux(): boolean;
`,
    );
    const check = negative => {
        const body = [
            'import { linux } from "./platform";',
            'import { absentOnThisSystem } from "std.math";',
            "export function main(): void {",
            "    if (" + (negative ? "!" : "") + "linux()) absentOnThisSystem();",
            "}",
        ];
        writeFileSync(join(at, "src/main.ts"), body.join("\n"));
        return run(at, "check");
    };
    const inactive = check(process.platform === "linux");
    assert.equal(inactive.code, 0, inactive.errors);
    const active = check(process.platform !== "linux");
    assert.equal(active.code, 1, active.errors);
    assert.match(active.errors, /absentOnThisSystem/);
});

test("new writes only Tsonic files and points to manual setup", () => {
    for (const library of [true, false]) {
        const at = join(folder, library ? "new-lib" : "new-app");
        mkdirSync(at);
        const result = library ? run(at, "new", "--library", "helpers") : run(at, "new");
        assert.equal(result.code, 0, result.errors);
        const help = run(at, "help");
        assert.equal(help.code, 0, help.errors);
        assert.match(help.out, /^Set up the platform project yourself\.\npixi init /);
        assert.ok(result.out.endsWith(help.out));
        assert.deepEqual(readdirSync(at).sort(), ["src", "tsconfig.json", "tsonic.json"]);
        assert.deepEqual(readdirSync(join(at, "src")), [library ? "index.ts" : "main.ts"]);
        const settings = JSON.parse(readFileSync(join(at, "tsconfig.json"), "utf8"));
        assert.deepEqual(settings.compilerOptions.moduleSuffixes, [".mojo", ""]);
        assert.deepEqual(settings.compilerOptions.paths, {
            "*": ["./node_modules/*/types/index.d.ts", "./node_modules/*/src/index.ts"],
        });
    }
});
test("new keeps the existing platform project", () => {
    const at = join(folder, "new"),
        own = "[workspace]\n";
    mkdirSync(at);
    writeFileSync(join(at, "pixi.toml"), own);
    const { code, errors } = run(at, "new");
    assert.equal(code, 0, errors);
    for (const name of ["tsconfig.json", "tsonic.json", "src/main.ts"]) {
        assert.ok(existsSync(join(at, name)), name);
    }
    assert.equal(readFileSync(join(at, "pixi.toml"), "utf8"), own);
});

test("native files: later results, states, failures, a class, a folder beside a file, an installed library with its own", () => {
    const forms = [
        ["direct", null, []],
        ["inferred", "MutSpan[UInt8, _]", memoryCheck("-g1")],
        ["explicit", "MutSpan[UInt8, MutUnsafeAnyOrigin]", []],
        ["named", "Span[UInt8, o]", []],
    ];
    for (const [name, form, options] of forms) {
        const alias = text => {
            const changed = text.replace("Span[UInt8, MutUnsafeAnyOrigin]", form);
            return name === "named" ? changed.replace("def change(", "def change[o: MutOrigin, //](") : changed;
        };
        const client = placed(
            "natives-" + name,
            "test/command/natives",
            [greeter],
            form === null ? null : "src/clock.mojo",
            alias,
        );
        const { code, out, errors } = builtBy(client, options);
        assert.equal(code, 0, errors);
        assert.equal(
            out.slice(0, out.indexOf("outside")).trim().split("\n").join(", "),
            "304 name, end of 103, end of 102, end of 101, end of 100",
        );
    }
});

// One change of a native file, and what `build` says.
for (const [title, path, change, wanted] of [
    [
        "a span of unspecified origin",
        "src/clock.mojo",
        text =>
            text.replace("Span[UInt8, MutUnsafeAnyOrigin]", "Span[UInt8, _]").replace("buffer[1] = 9", "_ = buffer[1]"),
        /main\.ts:82:5 MOJO_LINK .*another change/,
    ],
    [
        "a read-only span",
        "src/clock.mojo",
        text =>
            text
                .replace("Span[UInt8, MutUnsafeAnyOrigin]", "Span[UInt8, ImmUnsafeAnyOrigin]")
                .replace("buffer[1] = 9", "_ = buffer[1]"),
        /main\.ts:82:5 MOJO_LINK .*another change/,
    ],
    [
        "a mutable binding",
        "src/clock.mojo",
        text => text.replace("def change(buffer", "def change(mut buffer"),
        /main\.ts:82:5 MOJO_LINK .*another change/,
    ],
    [
        "another type",
        "src/clock.mojo",
        text => text.replace("ms: UInt32", "ms: UInt64"),
        /src\/main\.ts:59:11 MOJO_LINK .*another sleep\. The declaration needs sleep\(UInt32\) -> Pending\[NoneType\]/,
    ],
    [
        "another convention",
        "src/clock.mojo",
        text => text.replace("def parse(text", "def parse(mut text"),
        /src\/main\.ts:76:30 MOJO_LINK .*another parse/,
    ],
    [
        "an input too many",
        "src/clock.mojo",
        text => text.replace("def reset(mut meter", "def reset(mut counts: Counts, mut more: Counts, mut meter"),
        /has another reset/,
    ],
    [
        "a state after the inputs",
        "src/clock.mojo",
        text =>
            text.replace(
                "mut counts: Counts, mut meter: Meter, label: String",
                "mut meter: Meter, label: String, mut counts: Counts",
            ),
        /has another counted/,
    ],
    [
        "a missing function",
        "src/clock.mojo",
        text => text.replace("def parse(", "def read(").replace("raises -> Int32", "raises -> Int32"),
        /has no parse/,
    ],
    [
        "an error that the rules exclude",
        "src/clock.mojo",
        text => text.replace("label: String) -> UInt32", "label: String) raises -> UInt32"),
        /has count, which raises/,
    ],
    [
        "a mistake in the file",
        "src/clock.mojo",
        text => text + "\nnonsense nonsense\n",
        /Mojo cannot read the native files of this package/,
    ],
    ["a missing struct", "src/clock.mojo", text => text.replaceAll("Meter", "Metre"), /has no struct Meter/],
]) {
    test("a native file with " + title, () => {
        const { code, errors } = run(
            placed("wrong " + title, "test/command/natives", [greeter], path, change),
            "build",
        );
        assert.equal(code, 1, errors);
        assert.match(errors, wanted);
    });
}

test("a package that only the application depends on cannot be imported by an installed one", () => {
    const wrong = text => text.replace('"./frame"', '"other"');
    const at = placed("foreign", "test/command/natives", [greeter, other], "node_modules/greeter/src/index.ts", wrong);
    const { code, errors } = run(at, "check");
    assert.equal(code, 1);
    assert.match(errors, /greeter\/src\/index\.ts:1:.*other/);
});

test("a name of a package of Mojo that is not there", () => {
    const at = placed(
        "later",
        "test/command/hello",
        [],
        "src/main.ts",
        text => 'import { pad } from "acme.text";\n' + text.replace("check(twice(21));", 'check(twice(21)); pad("a");'),
    );
    const { code, errors } = run(at, "check");
    assert.equal(code, 1);
    assert.match(errors, /acme\.text/);
});

test("another version of Mojo is refused with both versions", () => {
    const at = placed("old", "test/reader/forms", []);
    writeFileSync(join(at, ".pixi/envs/default/bin/mojo"), "#!/bin/sh\necho 'Mojo 1.2.0 (abc)'\n");
    const { code, errors } = run(at, "check");
    assert.equal(code, 1);
    assert.match(errors, /MOJO_VERSION .*1\.3\.0.*1\.2\.0/);
    assert.match(errors, /Run pixi add mojo==1\.3\.0\. See https:\/\/tsonic\.org\/handbook\/mojo\/build\//);
});

for (const [kind, hidden, raises] of [
    ["loop", "mut loop: Loop, ", ""],
    ["state", "mut counts: Counts, ", " raises"],
]) {
    for (const order of ["first", "last"]) {
        test(`ambiguous native mark with a hidden ${kind} ${order}`, () => {
            const changed = text => {
                const plain = "def mark(text: String):\n    print(text)";
                const extra = `def mark(${hidden}text: String)${raises}:\n    print(text)`;
                return text.replace(plain, (order === "first" ? [extra, plain] : [plain, extra]).join("\n\n\n"));
            };
            const at = placed(`mark-${kind}-${order}`, "test/command/natives", [greeter], "src/clock.mojo", changed);
            const { code, errors } = run(at, "check");
            assert.equal(code, 1, errors);
            assert.match(errors, /src\/main\.ts:32:9 MOJO_LINK .*has several implementations of mark\(String\)/);
        });
    }
}

for (const [title, script, message] of [
    ["four components", "echo 'Mojo 1.3.0.1'", /1\.3\.0.*1\.3\.0\.1/],
    ["suffix", "echo 'Mojo 1.3.0-dev'", /1\.3\.0.*1\.3\.0-dev/],
    ["prefix", "echo 'Mojo v1.3.0'", /There is no Mojo here.*1\.3\.0/],
    ["missing", "exit 127", /There is no Mojo here.*1\.3\.0/],
    ["failed", "echo 'Mojo 1.3.0'; exit 1", /There is no Mojo here.*1\.3\.0/],
    ["old", "echo 'Mojo 1.2.0'", /1\.3\.0.*1\.2\.0/],
]) {
    test(`${title} tool gives one version finding even without imports`, () => {
        const at = placed(
            "tool-" + title,
            "test/command/hello",
            [],
            "src/main.ts",
            () => "export function main(): void {}\n",
        );
        writeFileSync(join(at, ".pixi/envs/default/bin/mojo"), `#!/bin/sh\necho "$1" >> queries\n${script}\n`);
        assert.equal(run(at, "--version").code, 0);
        assert.equal(existsSync(join(at, "queries")), false);
        for (const word of ["check", "build"]) {
            const { code, errors } = run(at, word);
            assert.equal(code, 1, errors);
            assert.match(errors, /tsonic\.json.*MOJO_VERSION/);
            assert.match(errors, message);
            assert.equal(errors.trim().split("\n").length, 1, errors);
        }
        assert.equal(readFileSync(join(at, "queries"), "utf8"), "--version\n--version\n");
        assert.equal(existsSync(join(at, "out")), false);
    });
}

test("the version check also supplies the version of std", () => {
    const at = placed(
        "std-version",
        "test/command/hello",
        [],
        "src/main.ts",
        () =>
            'import { exp } from "std.math";\nexport function main(): void { if (unsafe(() => exp(0.0)) !== 1.0) throw new Error("exp"); }\n',
    );
    const path = join(at, ".pixi/envs/default/bin/mojo");
    writeFileSync(path, readFileSync(path, "utf8").replace("exec ", 'echo "$1" >> queries\nexec '));
    const { code, errors } = run(at, "check");
    assert.equal(code, 0, errors);
    assert.equal(readFileSync(join(at, "queries"), "utf8"), "--version\ndoc\n");
});

test("a client with no input reads EOF", async () => {
    const source = 'process.stdin.resume().on("end", () => console.log("finished"));';
    const result = await limitedAsync(process.execPath, ["-e", source], folder);
    assert.equal(result.code, 0, result.errors);
    assert.equal(result.out, "finished\n");
});

test("an installed client inside the provider distinguishes an exit from a failed build", async () => {
    const provider = join(folder, "provider"),
        at = join(provider, ".temp/client");
    cpSync(other.tsonic, provider, { recursive: true });
    writeFileSync(join(provider, "package.json"), JSON.stringify({ name: "@tsonic/other", version: other.version }));
    mkdirSync(join(at, "src"), { recursive: true });
    writeFileSync(
        join(at, "src/main.ts"),
        'import { framed } from "other";\nexport function main(): void { throw new Error(framed("client error")); }\n',
    );
    const result = await runClient(at, provider);
    assert.equal(result.ok, true, result.errors);
    assert.equal(result.code, 1);
    assert.equal(result.output, "");
    assert.match(result.errors, /client error/);
    const checked = join(provider, ".temp/checked");
    cpSync(join(at, "src"), join(checked, "src"), { recursive: true });
    const second = await runClient(checked, provider, memoryCheck());
    assert.equal(second.ok, true, second.errors);
    assert.equal(second.code, result.code);
    assert.equal(second.output, result.output);
    assert.match(second.errors, /client error/);
    const wrong = join(provider, ".temp/wrong");
    mkdirSync(join(wrong, "src"), { recursive: true });
    writeFileSync(join(wrong, "src/main.ts"), "export function main(): void { missing(); }\n");
    const refused = await runClient(wrong, provider);
    assert.equal(refused.ok, false);
    assert.equal(refused.code, "build");
    assert.equal(refused.buildCode, 1);
    assert.match(refused.errors, /missing/);
});

test("native callbacks read, reenter, fail, cancel or end at shutdown", () => {
    const at = placed("callbacks", "test/command/callbacks", []);
    const { code, out, errors } = builtBy(at, memoryCheck());
    assert.equal(code, 0, errors);
    assert.equal(out, "5\n6\n9\n8\n7\nstate\n");
});

test("a native failure crosses a user catch with its place and reaches a listener only once", () => {
    const at = placed("forward", "test/command/callbacks", [], "src/main.ts", () =>
        [
            'import { opaque, signal } from "./problems";',
            'import { log } from "./edge";',
            "export function main(): void {",
            '    try { opaque(); } catch (e) { if (e.message.endsWith("Opaque")) log(1); }',
            "    try { signal(); } catch (e) {",
            '        if (e.message === "hook") log(2);',
            "        throw move(e);",
            "    }",
            "}",
        ].join("\n"),
    );
    const { code, out, errors } = builtBy(at, memoryCheck());
    assert.equal(code, 1, errors);
    assert.equal(out, "1\noffered listener\n2\n");
    assert.equal(errors, "Error: hook\n    at library.ts:4:9\n");
});

test("native loans, owners and optional results preserve the original error", () => {
    const at = placed("errors", "test/command/callbacks", [], "src/main.ts", () =>
        [
            'import { signal, inspect, forward, inspectMaybe, forwardMaybe } from "./problems";',
            "export function main(): void {",
            "    inspectMaybe(forwardMaybe(null));",
            "    try { signal(); } catch (e) {",
            "        inspect(e);",
            "        const result = forwardMaybe(forward(move(e)));",
            "        inspectMaybe(result);",
            "        if (result !== null) throw move(result);",
            "    }",
            "}",
        ].join("\n"),
    );
    const { code, out, errors } = builtBy(at, memoryCheck());
    assert.equal(code, 1, errors);
    assert.equal(out, "none\noffered listener\nhook library.ts:4:9 True\nhook library.ts:4:9 True\n");
    assert.equal(errors, "Error: hook\n    at library.ts:4:9\n");
});

test("a native listener can register the same type during a call and during release", () => {
    const at = placed("recursive", "test/command/callbacks", [], "src/main.ts", () =>
        readFileSync("test/command/recursive.ts", "utf8"),
    );
    const { code, out, errors } = builtBy(at, memoryCheck());
    assert.equal(code, 0, errors);
    assert.equal(out, "2\n1\n0\n4\n1\n0\n");
    const types = readFileSync(join(at, "out/mojo/tsonic_types.mojo"), "utf8");
    assert.equal(types.match(/var callFunction_[a-f0-9]{8}(?:[a-f0-9]{8})?: def\(/g)?.length, 1);
    assert.equal(types.match(/var releaseFunction_[a-f0-9]{8}(?:[a-f0-9]{8})?: def\(/g)?.length, 1);
});

test("native callback bounds must refine the runtime trait", () => {
    const at = placed("unrelated", "test/command/callbacks", [], "src/edge.mojo", text =>
        text.replace("MapOne(Callback)", "MapOne(Movable)"),
    );
    const { code, errors } = run(at, "build");
    assert.notEqual(code, 0);
    assert.match(errors, /MOJO_LINK .*another apply/);
});

test("Mojo checks the signature of a native callback", () => {
    const at = placed("signature", "test/command/callbacks", [], "src/edge.mojo", text =>
        text.replace("Loop, n: Int32)", "Loop, n: Int64)").replace("f.invoke(loop, n)", "f.invoke(loop, Int64(n))"),
    );
    assert.throws(() => builtBy(at), /does not conform|does not implement|conformance|signature mismatch/);
});

test("a failing native callback end leaves all handlers and library states cleaned up before reporting", () => {
    const at = placed("failed-end", "test/command/callbacks", [], "src/edge.mojo", text =>
        text.replace("_ = loop.call(0, Job[F](f^, False))", "_ = loop.call(0, Job[F](f^, True))"),
    );
    const { code, out, errors } = builtBy(at);
    assert.equal(code, 1, errors);
    assert.equal(out, "5\n6\n9\n8\n7\nstate\n");
    assert.equal(errors, "Error: end failed\n    at edge.mojo\n");
});

test("a native callback owning a drop cannot be abandoned by the native file", () => {
    const at = placed("abandon", "test/command/callbacks", [], "src/edge.mojo", text =>
        text.replace("self.f^.end(loop)", "pass"),
    );
    assert.throws(() => builtBy(at), /abandoned without being explicitly destroyed|not deinit|not released/);
});

test("a native callback cannot require a generated class in the native trait", () => {
    const at = placed("program-input", "test/command/callbacks", []);
    writeFileSync(
        join(at, "src/edge.ts"),
        `import { attr, native } from "lang:attributes";
export class Box {}
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }),
    { f: native({ keeps: true, calls: ["later"], accepts: "native" }) });
export declare function cancel(f: owned<(b: Box) => void>): void;
`,
    );
    writeFileSync(
        join(at, "src/main.ts"),
        'import { Box, cancel } from "./edge";\nexport function main(): void { cancel(move((b: Box): void => {})); }\n',
    );
    const { code, errors } = run(at, "build");
    assert.notEqual(code, 0);
    assert.match(errors, /MOJO_LINK .*\(\) => f\(value\)/);
});

test("a native callback leaves class, union, list, capture and record values of the same signature unchanged", () => {
    const at = placed("containers", "test/command/callbacks", [], "src/main.ts", () =>
        readFileSync("test/command/containers.ts", "utf8"),
    );
    const { code, out, errors } = builtBy(at, memoryCheck());
    assert.equal(code, 0, errors);
    assert.equal(out, "1\n2\n3\n4\n5\nstate\n");
});

test("a native generic class keeps its parameters across modules, method arguments, loans and handle comparisons", () => {
    const at = placed("types", "test/command/types", []);
    const { code, errors } = builtBy(at, memoryCheck());
    assert.equal(code, 0, errors);
});

test("a native generic can return the caller's records inside an asynchronous list", () => {
    const at = placed("pending-list", "test/command/types", []);
    writeFileSync(
        join(at, "src/box.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({ types: [{ takes: "any" }], fails: false, thread: "program", requires: "nothing" }),
    { items: native({ keeps: true }) });
export declare function back<T>(items: owned<T[]>): Task<T[]>;
`,
    );
    writeFileSync(
        join(at, "src/box.mojo"),
        `from tsonic_runtime.task import Pending

def back[T: Movable & Deinitable, //](var items: List[T]) -> Pending[List[T]]:
    return Pending[List[T]](items^)
`,
    );
    writeFileSync(
        join(at, "src/main.ts"),
        `import { back } from "./box";
type Point = { x: int32, y: int32 };
export async function main(): Task<void> {
    const points = await back<Point>([{ x: 3, y: 5 }]);
    if (points[0].x !== 3 || points[0].y !== 5) throw new Error("Changed record");
}
`,
    );
    const { code, errors } = builtBy(at);
    assert.equal(code, 0, errors);
});

test("a native generic class accepts an argument with its own documented trait", () => {
    const at = placed("native-trait", "test/command/types", [], "src/box.mojo", text =>
        text.replace("Movable & Deinitable", "Movable & Deinitable & ImplicitlyCopyable"),
    );
    writeFileSync(
        join(at, "src/main.ts"),
        `import { Box, Key } from "./box";
export function main(): void {
    const key = new Key(7);
    let box = new Box<Key>();
    box.push(copy(key));
    if (box.read() !== key) throw new Error("handle changed");
}
`,
    );
    const { code, errors } = builtBy(at);
    assert.equal(code, 0, errors);
});

for (const [what, path, change, message] of [
    [
        "missing trait",
        "box.mojo",
        text => text.replace("Movable & Deinitable", "Movable & Deinitable & Hashable"),
        /MOJO_LINK .*Hashable.*Camera/,
    ],
    [
        "planned release",
        "model.ts",
        text => text.replace("readonly n", "@drop end(this: mut<Camera>): void {}\n    readonly n"),
        /MOJO_LINK .*Camera.*planned release/,
    ],
    [
        "wrong arity",
        "box.mojo",
        text => text.replace("Element: Movable", "Other: Movable, Element: Movable"),
        /MOJO_LINK .*Box.*1 type parameter/,
    ],
    ["missing identity", "box.mojo", text => text.replace(", Identifiable", ""), /MOJO_LINK .*Key.*Identifiable/],
]) {
    test("a native generic class reports " + what, () => {
        const at = placed(what, "test/command/types", [], "src/" + path, change);
        const { code, errors } = run(at, "build");
        assert.notEqual(code, 0);
        assert.match(errors, message);
    });
}

for (const [what, declaration, call, column, advice] of [
    ["record", "(): { n: int32 }", "const row = request();", 44, "construct the program result"],
    ["function", "(): () => void", "const f = request(); f();", 42, "return the function"],
    ["list", "(items: owned<(() => void)[]>): void", "request([(): void => {}]);", 32, "list of functions"],
]) {
    test("a native " + what + " signature with no Mojo form points to the target file", () => {
        const at = placed(what, "test/command/callbacks", []);
        const inputs =
            what === "list"
                ? ', { items: native({ keeps: false, calls: ["during"], accepts: "native", escapes: "no" }) }'
                : "";
        writeFileSync(
            join(at, "src/edge.ts"),
            `import { attr, native } from "lang:attributes";
attr(native({ fails: false, requires: "nothing", thread: "program" })${inputs});
export declare function request${declaration};
`,
        );
        writeFileSync(
            join(at, "src/main.ts"),
            'import { request } from "./edge";\nexport function main(): void { ' + call + " }\n",
        );
        const { code, errors } = run(at, "build");
        assert.notEqual(code, 0);
        assert.match(errors, new RegExp(`^src/main\\.ts:2:${column} MOJO_LINK .*boundary\\.mojo\\.ts`, "m"));
        assert.ok(errors.includes(advice), errors);
    });
}

for (const [what, definition, type, value] of [
    ["nested owner", "class Held { @drop end(this: mut<Held>): void {} }", "Held[]", "holder.push([new Held()]);"],
    ["task", "async function tick(): Task<int32> { return 1; }", "Task<int32>", "holder.push(tick());"],
    [
        "owned capture",
        "function saved(): () => int32 { const x = new Shared<int32>(2); return move((): int32 => x.value); }",
        "() => int32",
        "const callback = saved(); callback();",
    ],
]) {
    test("a native generic class reports a " + what + " needing the release plan", () => {
        const main = [
            'import { Box } from "./box";',
            definition,
            "export function main(): void {",
            "    let holder = new Box<" + type + ">();",
            "    " + value,
            "}",
        ].join("\n");
        const at = placed(what, "test/command/types", [], "src/main.ts", () => main);
        const { code, errors } = run(at, "build");
        assert.notEqual(code, 0);
        assert.match(errors, /src\/main\.ts:4:.*MOJO_LINK .*planned release/);
    });
}

test("the compiler platform checks row positions before growing the list and ends each owner once", () => {
    const at = placed("rows", "test/command/callbacks", []);
    cpSync("test/command/rows.ts", join(at, "src/main.ts"));
    cpSync("platform/list.ts", join(at, "src/rows.ts"));
    const { code, out, errors } = builtBy(at);
    assert.equal(code, 0, errors);
    assert.equal(out, "2\n3\n4\n5\n1\n6\n");
});

function genericFunction(name, bound, definition, body) {
    const at = placed("bound-" + name, "test/command/callbacks", []);
    const put = (name, text) => writeFileSync(join(at, "src", name), text + "\n");
    put(
        "edge.ts",
        `import { attr, native } from "lang:attributes";
attr(native({ fails: false, requires: "nothing", thread: "program" }),
    { items: native({ escapes: "no", calls: [] }) });
export declare function inspect<T>(items: T[]): uint32;`,
    );
    put("edge.mojo", "def inspect[U: " + bound + ", //](items: List[U]) -> UInt32:\n    return UInt32(len(items))");
    put(
        "main.ts",
        [
            'import { inspect } from "./edge";',
            definition,
            "export function main(): void {",
            '    if (inspect<string>(["one"]) !== 1) throw new Error("wrong count");',
            "    " + body,
            "}",
        ].join("\n"),
    );
    return at;
}

for (const [what, extra, definition, body, expected] of [
    [
        "planned element",
        "",
        "class Held { @drop end(this: mut<Held>): void {} }",
        "inspect<Held>([new Held()]);",
        /Deinitable for Held/,
    ],
    [
        "loan",
        " & Hashable",
        "class Camera { readonly n: int32; constructor(n: int32) { this.n = n; } }",
        "const items: Camera[] = [new Camera(2)]; const loan: borrow<Camera[]> = items; inspect(loan);",
        /Hashable for Camera/,
    ],
    ["function", " & Hashable", "", "inspect<() => int32>([]);", /Hashable for a function/],
    ["union", " & Hashable", "", "inspect<int32 | string>([]);", /Hashable for a union/],
]) {
    test("a native generic function checks the second instance with a " + what, () => {
        const at = genericFunction(what, "Movable & Deinitable" + extra, definition, body);
        const { code, errors } = run(at, "build");
        assert.notEqual(code, 0);
        assert.match(errors, /src\/main\.ts:5:.*MOJO_LINK .*inspect requires /);
        assert.match(errors, expected);
    });
}

test("a native generic function reads a loan of planned elements with only a Movable bound", () => {
    const at = genericFunction(
        "through",
        "Movable",
        "class Held { @drop end(this: mut<Held>): void {} }",
        'const items: Held[] = [new Held()]; if (inspect(items) !== 1) throw new Error("wrong count");',
    );
    const { code, errors } = builtBy(at);
    assert.equal(code, 0, errors);
});

test("a library selects the named entries and has no launcher", () => {
    const at = exporting("exports", { "src/twice.ts": ["twice"], "src/jobs.ts": ["ready", "fail"] });
    writeFileSync(
        join(at, "src/jobs.ts"),
        [
            "export function other(): int32 { return 0; }",
            "export async function ready(): Task<int32> { return 3; }",
            'export function fail(): int32 { throw new Error("failed"); }',
        ].join("\n"),
    );
    const { code, out, errors } = run(at, "build");
    assert.equal(code, 0, errors);
    assert.doesNotMatch(out, /mojo build/);
    const root = join(at, "out/mojo"),
        manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
    assert.equal(manifest.start, null);
    assert.equal(existsSync(join(root, "start.mojo")), false);
    assert.deepEqual(
        manifest.exports.map(row => [row.name, row.fails, row.waits]),
        [
            ["twice", false, false],
            ["ready", false, true],
            ["fail", true, false],
        ],
    );
    const first = manifest.exports[0];
    writeFileSync(
        join(at, "use.mojo"),
        "from " + first.module + " import " + first.symbol + "\n\ndef main():\n    print(" + first.symbol + "(21))\n",
    );
    const called = limited(join(at, ".pixi/envs/default/bin/mojo"), ["run", "-I", root, "use.mojo"], { cwd: at });
    assert.equal(called.code, 0, called.errors);
    assert.equal(called.out.trim(), "42");
});

for (const [reason, names, wanted] of [
    ["empty", [], /At least one function has to be named/],
    ["missing", ["thrice"], /MOJO_EXPORT .*does not export a function thrice/],
    [
        "repeated",
        ["twice", "twice"],
        /MOJO_EXPORT .*index 1 in .*twice\.ts.*Several selected functions are exported as twice/,
    ],
]) {
    test("a library refuses " + reason + " export names", () => {
        const at = exporting("export-" + reason, { "src/twice.ts": names });
        const { code, errors } = run(at, "check");
        assert.equal(code, 1, errors);
        assert.match(errors, wanted);
        assert.equal(existsSync(join(at, "out")), false);
    });
}

for (const [title, present, diagnostic] of [
    ["missing native file", false, /MOJO_LINK .*no native file .*twice\.mojo for twice/],
    ["native file outside a package", true, /MOJO_LINK .*needs a file __init__\.mojo/],
]) {
    test(title, () => {
        const at = placed(
            title,
            "test/command/hello",
            [],
            "src/twice.ts",
            () => `import { attr, native } from "lang:attributes";
attr(native({ fails: false, requires: "nothing", thread: "program" }));
export declare function twice(n: int32): int32;
`,
        );
        if (present) {
            writeFileSync(join(at, "src/twice.mojo"), "def twice(n: Int32) -> Int32:\n    return n * 2\n");
        }
        const { code, errors } = run(at, "check");
        assert.equal(code, 1, errors);
        assert.match(errors, diagnostic);
    });
}

test("a missing std gives one instruction even for many native declarations", () => {
    const at = placed("no-std", "test/command/natives", [greeter]);
    const script = [
        "#!/bin/sh",
        'if [ "$1" = "--version" ]; then echo "Mojo 1.3.0"; exit 0; fi',
        "echo \"file.mojo:2:1: error: unable to locate module 'std'\" >&2",
        'echo "more errors" >&2',
        "exit 1",
    ];
    writeFileSync(join(at, ".pixi/envs/default/bin/mojo"), script.join("\n"));
    const { code, errors } = run(at, "check");
    assert.equal(code, 1, errors);
    assert.match(errors.trim(), /^.*MOJO_LINK .*could not find std.*pixi run\.$/);
});

test("the printed Mojo command uses the existing application output", () => {
    const at = join(folder, "configured");
    mkdirSync(join(at, "src"), { recursive: true });
    const output = 'made by "A" and B\'s/{target}';
    const settings = { main: "src/main.ts", targets: { mojo: { output } }, output: "elsewhere" };
    writeFileSync(join(at, "tsonic.json"), JSON.stringify(settings));
    writeFileSync(join(at, "src/main.ts"), "export function main(): void {}\n");
    const made = run(at, "new");
    assert.equal(made.code, 0, made.errors);
    assert.equal(existsSync(join(at, "pixi.toml")), false);
    environment(at);
    const { code, errors, out } = run(at, "build");
    assert.equal(code, 0, errors);
    const line = out.split("\n").find(row => row.startsWith("mojo build "));
    assert.ok(line);
    assert.ok(existsSync(join(at, output.replace("{target}", "mojo"), "start.mojo")));
    const invoked = limited("sh", ["-c", 'PATH="$PWD/.pixi/envs/default/bin:$PATH"\n' + line], { cwd: at });
    assert.equal(invoked.code, 0, invoked.errors);
    assert.equal(limited(join(at, "app"), []).code, 0);
});

test("a library manifest preserves a quote and control codes in a file name", () => {
    const stem = 'label"\u0005\u001f',
        file = "src/" + stem + ".ts";
    const at = exporting("control-codes", { [file]: ["value"] });
    writeFileSync(join(at, file), "export function value(): int32 { return 7; }\n");
    const { code, errors } = run(at, "build");
    assert.equal(code, 0, errors);
    const manifest = JSON.parse(readFileSync(join(at, "out/mojo/manifest.json"), "utf8"));
    assert.equal(manifest.exports[0].module, "tsonic_program.project." + stem);
    assert.ok(manifest.files.includes("tsonic_program/project/" + stem + ".mojo"));
});

test("a native class outside a Mojo package names the missing package file", () => {
    const at = placed(
        "no-type-package",
        "test/command/hello",
        [],
        "src/main.ts",
        () => 'import { Meter } from "./clock";\nexport function main(): void { const m = new Meter(1); }\n',
    );
    for (const name of ["clock.ts", "clock.mojo"]) {
        cpSync(join("test/command/natives/src", name), join(at, "src", name));
    }
    const { code, errors } = run(at, "check");
    assert.equal(code, 1, errors);
    assert.match(errors, /MOJO_LINK .*clock\.mojo.*needs a file __init__\.mojo/);
});

test("only the acknowledged index loses its check, including in an instance", () => {
    const at = placed("one-bound", "test/command/hello", [], "src/main.ts", () =>
        [
            "function get<T extends Copy>(xs:T[], i:uint32):T { return unsafe(()=>xs[i]); }",
            "function inc(xs:mut<int32[]>, ys:int32[], i:uint32):int32 {",
            "    unsafe(()=>xs[i] = ys[i]);",
            "    unsafe(()=>xs[i] += 2);",
            "    const read = get<int32>(xs,i);",
            '    if (unsafe(()=>xs[i]) !== xs[i]) throw new Error("second access");',
            "    return read;",
            "}",
            "export function main():void {",
            "    let xs:int32[]=[0]; const ys:int32[]=[7];",
            '    if (inc(xs,ys,0) !== 9) throw new Error("update");',
            "}",
        ].join("\n"),
    );
    const guards = () =>
        readFileSync(join(at, "out/mojo/tsonic_program/project/main.mojo"), "utf8").match(
            /check(?:index|edelement)\(/g,
        ) ?? [];
    assert.notEqual(run(at, "check", "--test", "--test").code, 0);
    assert.equal(run(at, "check", "--test", "--diagnostics", "2").code, 0);
    assert.equal(existsSync(join(at, "out")), false);
    const ordinary = builtBy(at);
    assert.equal(ordinary.code, 0, ordinary.errors);
    assert.deepEqual(guards(), ["checkindex(", "checkindex("]);
    assert.match(
        readFileSync(join(at, "out/mojo/tsonic_program/project/main.mojo"), "utf8"),
        /checkindex\(\w+, UInt32\(len\(xs\)\), "[^"]*main.ts:6:31"/,
    );
    const checked = run(at, "build", "--diagnostics", "2", "--test");
    assert.equal(checked.code, 0, checked.errors);
    assert.deepEqual(guards(), Array(6).fill("checkindex("));
});

test("an acknowledged invalid store fails before its right side under --test", () => {
    const at = placed("test-store", "test/command/hello", [], "src/main.ts", () =>
        [
            'function right():int32 { throw new Error("right side ran"); }',
            "export function main():void {",
            "    let xs:int32[]=[7];",
            "    try { unsafe(()=>xs[1]=right()); } catch (e) {",
            '        if (e.message.contains("index") && xs[0] === 7) return;',
            "    }",
            '    throw new Error("missed bound");',
            "}",
        ].join("\n"),
    );
    const made = run(at, "build", "--test");
    assert.equal(made.code, 0, made.errors);
    const result = runBuilt(at, made.out);
    assert.equal(result.code, 0, result.errors);
});

test("a source C name survives compilation of the application", () => {
    const result = echoApplication();
    assert.equal(result.code, 0, result.errors);
    if (process.platform === "darwin") {
        assert.equal(result.out, "-123\n");
    } else {
        assert.match(result.out, /\bT tsonic_echo$/m);
    }
});

test("a shared library exports the source C name", () => {
    const at = exporting("shared-symbol", { "src/echo.ts": ["echo"] });
    writeFileSync(join(at, "src/echo.ts"), echo("export "));
    const symbols = sharedSymbols(at);
    assert.equal(symbols.code, 0, symbols.errors);
    assert.match(symbols.out, process.platform === "darwin" ? /\bT _tsonic_echo$/m : /\bT tsonic_echo$/m);
});
entryTests();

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
