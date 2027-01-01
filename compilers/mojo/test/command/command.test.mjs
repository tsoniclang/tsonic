// The command as `tsonic-js` builds it: small packages are checked and built, and the line that it prints builds the program.
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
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
        assert.deepEqual(readFileSync(join(output, name)), readFileSync(join(source, name)), name);
    }
    const modules = readdirSync(join(at, "out/mojo"), { recursive: true })
        // `tsonic_sources` links the native files of the packages, which the compiler does not write.
        .filter(name => name.endsWith(".mojo") && !/^tsonic_(runtime|sources)\//.test(name))
        .sort();
    assert.deepEqual(manifest.files.toSorted(), modules);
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
        /main\.ts:98:5 MOJO_LINK .*another change/,
    ],
    [
        "a read-only span",
        "src/clock.mojo",
        text =>
            text
                .replace("Span[UInt8, MutUnsafeAnyOrigin]", "Span[UInt8, ImmUnsafeAnyOrigin]")
                .replace("buffer[1] = 9", "_ = buffer[1]"),
        /main\.ts:98:5 MOJO_LINK .*another change/,
    ],
    [
        "a mutable binding",
        "src/clock.mojo",
        text => text.replace("def change(buffer", "def change(mut buffer"),
        /main\.ts:98:5 MOJO_LINK .*another change/,
    ],
    [
        "another type",
        "src/clock.mojo",
        text => text.replace("ms: UInt32", "ms: UInt64").replace("return ms", "return UInt32(ms)"),
        /src\/main\.ts:71:23 MOJO_LINK .*another delay\. The declaration needs delay\(UInt32\) -> UInt32/,
    ],
    [
        "another convention",
        "src/clock.mojo",
        text => text.replace("def parse(text", "def parse(mut text"),
        /src\/main\.ts:88:30 MOJO_LINK .*another parse/,
    ],
    [
        "an input too many",
        "src/clock.mojo",
        text => text.replace("def reset(mut meter", "def reset(mut counts: Counts, mut more: Counts, mut meter"),
        /src\/clock\.ts:65:22 EXTERNAL02 What is stated about this function does not fit its type[^\n]*\n  related src\/clock\.ts:68:25/,
    ],
    [
        "a misplaced explicit owner",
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
        text => text.replace("def parse(", "def read("),
        /src\/clock\.ts:7:5 LINK03 "parse" The selected module does not export this name\./,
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
        /src\/clock\.ts:14:8 LINK07 "\.\/clock\.mojo" .*Mojo cannot read \.\/clock\.mojo\.[\s\S]*src\/clock\.mojo:84:1: error: expressions must not appear at file scope; move this into a function body/,
    ],
    [
        "a missing struct",
        "src/clock.mojo",
        text => text.replaceAll("Meter", "Metre"),
        /src\/clock\.ts:9:5 LINK03 "Meter" The selected module does not export this name\./,
    ],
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

for (const order of ["first", "last"]) {
    test("a native overload with an additional owner is distinct when " + order, () => {
        const changed = text => {
            const plain = "def mark(text: String):\n    print(text)";
            const extra = "def mark(mut counts: Counts, text: String) raises:\n    print(text)";
            return text.replace(plain, (order === "first" ? [extra, plain] : [plain, extra]).join("\n\n\n"));
        };
        const at = placed("mark-" + order, "test/command/natives", [greeter], "src/clock.mojo", changed);
        const { code, errors } = run(at, "check");
        assert.equal(code, 0, errors);
    });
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
            'import { unsafe } from "lang:unsafe";\nimport { exp } from "std.math";\nexport function main(): void { if (unsafe(() => exp(0.0)) !== 1.0) throw new Error("exp"); }\n',
    );
    const path = join(at, ".pixi/envs/default/bin/mojo");
    const log = 'for last do true; done\nprintf "%s %s\\n" "$1" "$last" >> queries\n';
    writeFileSync(path, readFileSync(path, "utf8").replace("exec ", log + "exec "));
    const { code, errors } = run(at, "check");
    assert.equal(code, 0, errors);
    const queries = readFileSync(join(at, "queries"), "utf8").trimEnd().split("\n");
    assert.equal(queries.shift(), "--version --version");
    assert.equal(new Set(queries).size, queries.length);
    const standard = "doc " + join(at, ".pixi/envs/default/lib/mojo/std.mojoc");
    assert.ok(queries.includes(standard));
    for (const query of queries) {
        if (query !== standard) {
            assert.match(query, /^doc .+\.mojo$/);
        }
    }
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

test("native callbacks read, reenter, fail and release after a timer", () => {
    const at = placed("callbacks", "test/command/callbacks", []);
    const { code, out, errors } = builtBy(at, memoryCheck());
    assert.equal(code, 0, errors);
    assert.equal(out, "5\n6\n9\n8\n7\nstate 1\n");
});

test("a native failure crosses a user catch with its place", () => {
    const at = placed("forward", "test/command/callbacks", [], "src/main.ts", () =>
        [
            'import { endsWith } from "common:text";',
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
    assert.equal(out, "1\n2\n");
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
    assert.equal(out, "none\nhook library.ts:4:9 False\nhook library.ts:4:9 False\n");
    assert.equal(errors, "Error: hook\n    at library.ts:4:9\n");
});

test("a native nullable error loan rejects a fixed erased origin", () => {
    const at = placed("erased-error", "test/command/callbacks", [], "src/problems.mojo", text =>
        text.replace("Pointer[Failure, _]", "Pointer[Failure, ImmUnsafeAnyOrigin]"),
    );
    writeFileSync(
        join(at, "src/main.ts"),
        ['import { inspectMaybe } from "./problems";', "export function main(): void { inspectMaybe(null); }"].join(
            "\n",
        ),
    );
    const { code, errors } = run(at, "build");
    assert.equal(code, 1, errors);
    assert.match(errors, /MOJO_LINK .*inspectMaybe/);
});

test("a native listener can register the same type during a call and during release", () => {
    const at = placed("recursive", "test/command/callbacks", [], "src/main.ts", () =>
        readFileSync("test/command/recursive.ts", "utf8"),
    );
    const { code, out, errors } = builtBy(at, memoryCheck());
    assert.equal(code, 0, errors);
    assert.equal(out, "2\n1\n0\n4\n1\n0\n");
    const program = join(at, "out/mojo/tsonic_program");
    const types = readFileSync(join(program, "tsonic/common/executor/turns.mojo"), "utf8");
    const main = readFileSync(join(program, "project/main.mojo"), "utf8");
    // The native edge belongs to the same module as its callback. Both registrations must use that pair.
    const edges = [...types.matchAll(/^struct (Edge_\d+)\(Tick, .*\n    var f: (\w+)$/gm)];
    assert.equal(edges.length, 1);
    const [, edge, callback] = edges[0];
    assert.equal(types.match(new RegExp("^struct " + callback + "\\b", "gm"))?.length, 1);
    const registrations = [...main.matchAll(/\blisten\((\w+)\((\w+)\(/g)];
    assert.deepEqual(
        registrations.map(match => match.slice(1)),
        [
            [edge, callback],
            [edge, callback],
        ],
    );
});

test("native callback bounds require an invoke method", () => {
    const at = placed("unrelated", "test/command/callbacks", [], "src/edge.mojo", text =>
        text.replace("def invoke(self, n:", "def unrelated(self, n:").replace("f.invoke(n)", "f.unrelated(n)"),
    );
    const { code, errors } = run(at, "build");
    assert.notEqual(code, 0);
    assert.match(errors, /MOJO_LINK .*another apply/);
});

test("Mojo checks the signature of a native callback", () => {
    const at = placed("signature", "test/command/callbacks", [], "src/edge.mojo", text =>
        text.replace("invoke(self, n: Int32)", "invoke(self, n: Int64)").replace("f.invoke(n)", "f.invoke(Int64(n))"),
    );
    assert.throws(() => builtBy(at), /does not conform|does not implement|conformance|signature mismatch/);
});

test("a failing native end releases both handlers and the registry before reporting", () => {
    const at = placed("failed-end", "test/command/callbacks", [], "src/edge.mojo", text =>
        text.replace(
            "registry.count += 1\n    f^.end()",
            'registry.count += 1\n    f^.end()\n    raise Failure("end failed", "edge.mojo")',
        ),
    );
    const { code, out, errors } = builtBy(at);
    assert.equal(code, 1, errors);
    assert.equal(out, "5\n6\n9\n8\n7\nstate 1\n");
    assert.equal(errors, "Error: end failed\n    at edge.mojo\n");
});

test("a native callback owning a drop cannot be abandoned by the native file", () => {
    const at = placed("abandon", "test/command/callbacks", [], "src/edge.mojo", text =>
        text.replace("f^.end()", "pass"),
    );
    assert.throws(() => builtBy(at), /abandoned without being explicitly destroyed|not deinit|not released/);
});

test("a native callback cannot require a generated class in the native trait", () => {
    const at = placed("program-input", "test/command/callbacks", []);
    writeFileSync(
        join(at, "src/edge.ts"),
        `import { attr, native } from "lang:attributes";
import { cancel as nativeCancel } from "./edge.mojo";
export class Box {}
attr(native({ binds: nativeCancel, fails: true, reenters: true, thread: "program", requires: "nothing" }),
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
    assert.equal(out, "1\n2\n3\n4\n5\nstate 1\n");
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
import { back as nativeBack } from "./box.mojo";
attr(native({ binds: nativeBack, types: [{ takes: "any" }], fails: false, thread: "program", requires: "nothing" }),
    { items: native({ keeps: false, escapes: "result", calls: [] }) });
export declare function returned<T>(items: owned<T[]>): origins<T[], items>;
export async function back<T>(items: owned<T[]>): Task<T[]> { return returned<T>(move(items)); }
`,
    );
    writeFileSync(
        join(at, "src/box.mojo"),
        `def back[T: Movable & Deinitable, //](var items: List[T]) -> List[T]:
    return items^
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

const typeApplications = `import { Box } from "./box";
import { Camera } from "./model";
export function main(): void {
    let box = new Box<int32>();
    const count = box.echo<int32>(9);
    const item = box.echo<Camera>(new Camera(4));
    if (count !== 9 || item.n !== 4) throw new Error("native method parameter");
}
`;

test("two types on the same native method keep its own parameter independent of the receiver", () => {
    const at = placed("own-parameter", "test/command/types", []);
    writeFileSync(join(at, "src/main.ts"), typeApplications);
    const { code, errors } = builtBy(at);
    assert.equal(code, 0, errors);
});

test("a native method cannot specialize a result to the first application", () => {
    const at = placed("fixed-result", "test/command/types", [], "src/box.mojo", text =>
        text.replace("-> V:\n        return value^", "-> Int32:\n        return 9"),
    );
    writeFileSync(join(at, "src/main.ts"), typeApplications);
    const { code, errors } = run(at, "build");
    assert.notEqual(code, 0);
    assert.match(errors, /MOJO_LINK .*echo/);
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
    box.push(key.clone());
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
        text =>
            'import { drop } from "lang:classes";\n' +
            text.replace("readonly n", "@drop end(this: mut<Camera>): void {}\n    readonly n"),
        /MOJO_LINK .*Camera.*planned release/,
    ],
    [
        "wrong arity",
        "box.mojo",
        text => text.replace("Element: Movable", "Other: Movable, Element: Movable"),
        /MOJO_LINK .*Box needs 1 parameter\(s\) including origins, found 2/,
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
        if (what !== "list") {
            writeFileSync(join(at, "src/edge.mojo"), "def request():\n    pass\n");
        }
        const inputs =
            what === "list"
                ? ', { items: native({ keeps: false, calls: ["during"], accepts: "native", escapes: "no" }) }'
                : "";
        writeFileSync(
            join(at, "src/edge.ts"),
            `import { attr, native } from "lang:attributes";
import { ${what === "list" ? "log" : "request"} as nativeRequest } from "./edge.mojo";
attr(native({ binds: nativeRequest, fails: false, requires: "nothing", thread: "program" })${inputs});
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
        "function saved(): () => int32 { const x = new Arc<int32>(2); return move((): int32 => x.value); }",
        "() => int32",
        "const callback = saved(); callback();",
    ],
]) {
    test("a native generic class reports a " + what + " needing the release plan", () => {
        const main = [
            'import { Box } from "./box"; import { drop } from "lang:classes"; import { Arc } from "common:arc";',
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

test("the compiler platform checks row positions before growing the list and ends each owner once", async () => {
    const at = placed("rows", "test/command/callbacks", []);
    cpSync("test/command/rows.ts", join(at, "src/main.ts"));
    const { selfBuildSources } = await import("@tsonic/host/build");
    const list = (await selfBuildSources("utf8")).get("frontend/platform/list.ts");
    writeFileSync(join(at, "src/rows.ts"), list);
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
import { inspect as nativeInspect } from "./edge.mojo";
attr(native({ binds: nativeInspect, types: [{ takes: "any" }], fails: false, requires: "nothing", thread: "program" }),
    { items: native({ escapes: "no", calls: [] }) });
export declare function inspect<T>(items: T[]): uint32;`,
    );
    put("edge.mojo", "def inspect[U: " + bound + ", //](items: List[U]) -> UInt32:\n    return UInt32(len(items))");
    put(
        "main.ts",
        [
            'import { inspect } from "./edge"; import { drop } from "lang:classes";',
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

for (const [title, present] of [
    ["missing native file", false],
    ["stand-alone native file without a package initializer", true],
]) {
    test(title, () => {
        const at = placed(
            title,
            "test/command/hello",
            [],
            "src/twice.ts",
            () => `import { attr, native } from "lang:attributes";
import { twice as nativeTwice } from "./twice.mojo";
attr(native({ binds: nativeTwice, fails: false, requires: "nothing", thread: "program" }));
export declare function twice(n: int32): int32;
`,
        );
        if (present) {
            writeFileSync(join(at, "src/twice.mojo"), "def twice(n: Int32) -> Int32:\n    return n * 2\n");
            const app = builtBy(at);
            assert.equal(app.code, 0, app.errors);
            return;
        }
        const { code, errors } = run(at, "check");
        assert.equal(code, 1, errors);
        assert.match(
            errors,
            /src\/twice\.ts:2:38 LINK07 "\.\/twice\.mojo" .*There is no native source file at src\/twice\.mojo\./,
        );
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

test("a stand-alone native class runs without a package initializer", () => {
    const at = placed("no-type-package", "test/command/hello", [], "src/main.ts", () =>
        [
            'import { attr, native } from "lang:attributes";',
            'import { Meter as NativeMeter } from "./clock.mojo";',
            'attr(native({ binds: NativeMeter, category: "owner", release: "platform" }), {',
            '    constructor: native({ fails: false, requires: "nothing", thread: "program" }),',
            "});",
            "export declare class Meter { constructor(start: uint32); }",
            "export function main(): void { const m = new Meter(1); }",
        ].join("\n"),
    );
    const clock = readFileSync("test/command/natives/src/clock.mojo", "utf8");
    writeFileSync(join(at, "src/clock.mojo"), clock.slice(clock.indexOf("struct Meter("), clock.indexOf("def reset(")));
    const app = builtBy(at);
    assert.equal(app.code, 0, app.errors);
    assert.equal(app.out, "end of 1\n");
});

test("only the acknowledged index loses its check, including in an instance", () => {
    const at = placed("one-bound", "test/command/hello", [], "src/main.ts", () =>
        [
            'import { unsafe } from "lang:unsafe";',
            'import { Copy } from "lang:capabilities";',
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
        /var (\w+): UInt32 = UInt32\(len\(xs\)\)\n\s+checkindex\(\w+, \1, "[^"]*main.ts:8:31"/,
    );
    const checked = run(at, "build", "--diagnostics", "2", "--test");
    assert.equal(checked.code, 0, checked.errors);
    assert.deepEqual(guards(), Array(6).fill("checkindex("));
});

test("an acknowledged invalid store fails before its right side under --test", () => {
    const at = placed("test-store", "test/command/hello", [], "src/main.ts", () =>
        [
            'import { unsafe } from "lang:unsafe";',
            'import { contains } from "common:text";',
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

await import("./providers.mjs");
