import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { before, test } from "node:test";
import { caseNames, readCase, selected } from "./cases.mjs";
import { node } from "./command.mjs";
import { complaints, differences } from "./difference.mjs";
import { compare } from "./run.mjs";
import { outcome } from "./outcome.mjs";

let folder,
    command,
    count = 0;
before(async () => {
    await mkdir(".temp", { recursive: true });
    folder = await mkdtemp(resolve(".temp/replay-test-"));
    // In place of a compiler: a command that runs its last argument, so the source of a case says what happens.
    command = join(folder, "command.mjs");
    await writeFile(command, 'import { resolve } from "node:path";\nawait import(resolve(process.argv.at(-1)));\n');
});

const result = (source, runs = []) =>
    outcome(
        {
            arguments: ["--out", "out", "main.mjs"],
            files: { "main.mjs": source },
            runs,
        },
        command,
        join(folder, "case" + (count += 1)),
    );

const accepting = `
    import { mkdirSync, writeFileSync } from "node:fs";
    mkdirSync("out");
    writeFileSync("out/manifest.json", JSON.stringify({ target: "js", program: "example", profile: "Node", start: null, exports: [], bindings: [] }));
    writeFileSync("out/module0.mjs", "export const answer = 42;");
    writeFileSync("run1.mjs", 'import { answer } from "./out/module0.mjs"; console.log(answer, process.env.EXTRA);');
    writeFileSync("run2.mjs", 'throw new RangeError("Bounds");');
`;
const refusing = (...lines) => "process.exitCode = 1; console.error(" + JSON.stringify(lines.join("\n")) + ");";

test("the example client uses the exported names of its current module", async () => {
    const {
        expected: { manifest },
        files,
    } = await readCase("examples/transform");
    assert.equal(manifest.target, "js");
    assert.equal(manifest.start, null);
    assert.deepEqual(
        manifest.exports.map(row => row.name),
        ["translate", "scale"],
    );
    for (const row of manifest.exports) {
        assert.equal(row.types, row.module.replace(/\.mjs$/, ".d.ts"));
    }
    assert.match(files["run1.mjs"], /manifest\.json.*\.exports/);
});

test("an accepted program has its manifest and the output of every run", async () => {
    assert.deepEqual(
        await result(accepting, [
            { arguments: ["run1.mjs"], environment: { EXTRA: "7" } },
            { arguments: ["run2.mjs"], environment: {} },
        ]),
        {
            result: "accepted",
            manifest: { target: "js", program: "example", profile: "Node", start: null, exports: [], bindings: [] },
            runs: [
                { status: 0, output: "42 7\n", error: null },
                { status: 1, output: "", error: "RangeError: Bounds" },
            ],
        },
    );
});

test("a script finds the module of the first entry, and the names of the modules do not matter", async () => {
    const script = 'import { answer } from "./out/@entry"; console.log(answer);';
    const source = `
        import { mkdirSync, writeFileSync } from "node:fs";
        mkdirSync("out");
        const entry = (module, name) => ({ module, name, parameters: [], result: "Direct" });
        const entries = [entry("module2.mjs", "answer"), entry("module0.mjs", "other"), entry("module2.mjs", "again")];
        writeFileSync("out/manifest.json", JSON.stringify({ target: "js", program: "example", profile: "Node", start: null, exports: entries, bindings: [] }));
        writeFileSync("out/module2.mjs", "export const answer = 42;");
        writeFileSync("out/module0.mjs", "export const other = 0;");
    `;
    const found = await outcome(
        {
            arguments: ["--out", "out", "main.mjs"],
            files: { "main.mjs": source, "run.mjs": script },
            runs: [{ arguments: ["run.mjs"], environment: {} }],
        },
        command,
        join(folder, "case" + (count += 1)),
    );
    assert.deepEqual(
        found.manifest.exports.map(entry => entry.module),
        ["module0.mjs", "module1.mjs", "module0.mjs"],
    );
    assert.deepEqual(found.runs, [{ status: 0, output: "42\n", error: null }]);
});

test("every file in a manifest must exist even without a client", async () => {
    const manifest = {
        target: "js",
        program: "example",
        profile: "Node",
        start: "start.mjs",
        exports: [{ module: "original.mjs", name: "run", types: "original.d.ts" }],
        bindings: [{ specifier: "../a%20file.mjs" }, { specifier: "node:fs" }, { specifier: "pkg" }],
    };
    const files = ["out/start.mjs", "out/original.mjs", "out/original.d.ts", "a file.mjs"];
    for (const omitted of [null, ...files]) {
        const source = `
            import { mkdirSync, writeFileSync } from "node:fs";
            mkdirSync("out");
            writeFileSync("out/manifest.json", ${JSON.stringify(JSON.stringify(manifest))});
            for (const file of ${JSON.stringify(files.filter(file => file !== omitted))}) writeFileSync(file, "");
        `;
        const found = await result(source);
        if (omitted === null) {
            assert.equal(found.result, "accepted");
        } else {
            const name = omitted.startsWith("out/") ? omitted.slice(4) : "../a%20file.mjs";
            assert.deepEqual(found, { result: "failed", error: "missing file " + name });
        }
    }
});

test("a refused program has its codes and places in order", async () => {
    assert.deepEqual(
        await result(
            refusing(
                "main.ts:2:5 SYN11 explained",
                "  related main.ts:1:1",
                'a/b.ts:1:7 BODY02 "x" explained',
                "main.ts@30 JS_EXPORT explained",
                " JS_PROVIDER explained",
                "IN05 utf8 main.ts explained",
            ),
        ),
        {
            result: "refused",
            diagnostics: [
                { code: "SYN11", place: "main.ts:2:5" },
                { code: "BODY02", place: "a/b.ts:1:7" },
                { code: "JS_EXPORT", place: "main.ts@30" },
                { code: "JS_PROVIDER", place: null },
                { code: "IN05", place: null },
            ],
        },
    );
});

const limit = "The budget for evaluationFrames is exceeded during constant: 256 used, 1 requested, 256 allowed.";
test("only a complete limit with its own trail is compared by dimension", async () => {
    const excerpt = ["    in the text of this `code`, at 4:", "    | word", "    |   ^^"];
    assert.deepEqual(await result(refusing(limit, "  at main.ts:1:41, 255 times", ...excerpt, "  at main.ts:2:51")), {
        result: "limited",
        dimension: "evaluationFrames",
    });
    const diagnostic = "main.ts:2:5 JS_ASYNC02 explained";
    assert.deepEqual(await result(refusing(diagnostic, "  related main.ts:1:1", ...excerpt, "  run · main.ts:3:4")), {
        result: "refused",
        diagnostics: [{ code: "JS_ASYNC02", place: "main.ts:2:5" }],
    });
    for (const extra of [
        "TypeError: internal",
        "warning: unexpected",
        "  warning: unexpected",
        "    at main",
        "",
        excerpt[0],
    ]) {
        for (const first of [limit, diagnostic]) {
            assert.equal((await result(refusing(first, extra))).result, "failed");
        }
    }
    for (const text of [
        [limit.slice(0, -1)],
        [limit, diagnostic],
        [diagnostic, limit],
        [limit, "  at main.ts:1:41", ...excerpt.slice(0, 2)],
    ]) {
        assert.equal((await result(refusing(...text))).result, "failed");
    }
    assert.equal((await result(accepting + 'console.error("warning");')).result, "failed");
});

test("a compiler that ends in another way has failed", async () => {
    const error = async source => {
        const { result: kind, error: text } = await result(source);
        assert.equal(kind, "failed");
        return text;
    };
    assert.equal(await error('throw new TypeError("internal");'), "TypeError: internal");
    assert.equal(
        await error(refusing("main.ts:2:5 SYN11 explained", "TypeError: internal", "    at main")),
        "TypeError: internal",
    );
    assert.equal(
        await error(refusing("main.ts:2:5 SYN11 explained", "warning: unexpected")),
        "main.ts:2:5 SYN11 explained\nwarning: unexpected",
    );
    assert.equal(await error(refusing("Usage: tsonic-js")), "Usage: tsonic-js");
    assert.equal(await error("process.exitCode = 1;"), "");
    assert.equal(await error("process.exitCode = 3;"), "status 3");
    assert.equal(await error('process.kill(process.pid, "SIGKILL");'), "ended by a signal or the time limit");
    assert.equal(await error(""), "no manifest");
});

const accepted = {
    result: "accepted",
    manifest: {
        target: "js",
        program: "example",
        profile: "Node",
        start: null,
        exports: [{ module: "module0.mjs", name: "go", parameters: ["Location", "Direct"], result: "Direct" }],
        bindings: [],
    },
    runs: [
        { status: 0, output: "1\n", error: null },
        { status: 1, output: "", error: "Error: x" },
    ],
};
const refused = {
    result: "refused",
    diagnostics: [
        { code: "SYN11", place: "main.ts:2:5" },
        { code: "BODY02", place: null },
    ],
};

test("each change of a expected outcome is one difference", () => {
    const changed = (expected, change) => {
        const found = structuredClone(expected);
        change(found);
        return differences(expected, found);
    };
    assert.deepEqual(
        changed(accepted, () => {}),
        [],
    );
    assert.deepEqual(
        changed(refused, () => {}),
        [],
    );
    assert.deepEqual(
        changed(refused, found => {
            found.diagnostics[0].code = "SYN12";
        }),
        [{ at: "diagnostics.0.code", expected: "SYN11", found: "SYN12" }],
    );
    assert.deepEqual(
        changed(refused, found => {
            found.diagnostics[0].place = "main.ts:2:6";
        }),
        [{ at: "diagnostics.0.place", expected: "main.ts:2:5", found: "main.ts:2:6" }],
    );
    assert.deepEqual(
        changed(refused, found => {
            found.diagnostics.pop();
        }),
        [{ at: "diagnostics.1", expected: { code: "BODY02", place: null }, found: undefined }],
    );
    assert.equal(
        changed(refused, found => {
            found.diagnostics.reverse();
        }).length,
        4,
    );
    assert.deepEqual(
        changed(accepted, found => {
            found.manifest.exports[0].parameters[1] = "Location";
        }),
        [{ at: "manifest.exports.0.parameters.1", expected: "Direct", found: "Location" }],
    );
    assert.deepEqual(
        changed(accepted, found => {
            found.manifest.extra = 1;
        }),
        [{ at: "manifest.extra", expected: undefined, found: 1 }],
    );
    assert.deepEqual(
        changed(accepted, found => {
            found.runs[0].output = "";
        }),
        [{ at: "runs.0.output", expected: "1\n", found: "" }],
    );
    assert.deepEqual(
        changed(accepted, found => {
            found.runs[1].status = 0;
        }),
        [{ at: "runs.1.status", expected: 1, found: 0 }],
    );
    assert.deepEqual(
        differences(accepted, refused).map(row => row.at),
        ["result", "manifest", "runs", "diagnostics"],
    );
    assert.deepEqual(differences({ result: "limited", dimension: "depth" }, { result: "limited", dimension: "work" }), [
        { at: "dimension", expected: "depth", found: "work" },
    ]);
    assert.deepEqual(
        changed(accepted, found => {
            found.manifest.exports[0].parameters[0] = "Direct";
        }),
        [{ at: "manifest.exports.0.parameters.0", expected: "Location", found: "Direct" }],
    );
});

test("a missing field differs from a specified null", () => {
    assert.deepEqual(complaints({ start: null }, {}), ["start: null expected, undefined found"]);
    assert.deepEqual(complaints({}, { start: null }), ["start: undefined expected, null found"]);
});

test("the command compares the cases that it is given", async () => {
    const name = "exports/aliases/exported-name-selects-one-function";
    const { expected } = await readCase(name);
    const compare = async (rows, choice = name) => {
        const place = join(folder, "answer" + (count += 1) + ".mjs");
        await writeFile(place, refusing(...rows.map(row => (row.place ?? "") + " " + row.code + " explained")));
        return node(".", ["test/programs/run.mjs", "compare", place, choice]);
    };
    const same = await compare(expected.diagnostics);
    assert.equal(same.status, 0, same.error);
    assert.match(same.output, /^1 cases, 0 with/);
    const other = await compare([{ ...expected.diagnostics[0], code: "JS_PROVIDER" }]);
    assert.equal(other.status, 1);
    assert.match(other.output, /diagnostics\.0\.code: "JS_EXPORT" expected, "JS_PROVIDER" found/);
    assert.match((await compare([], "exports/absent")).error, /No such case: exports\/absent/);
    assert.deepEqual(selected(["a/b", "a/c", "ab/c"], ["a"]), ["a/b", "a/c"]);
});

const bare = text => text.replace(/\s/g, "");

test("the corpus is complete", async () => {
    const names = await caseNames(),
        texts = new Set();
    const program = "tsonic-js " + JSON.parse(await readFile("package.json", "utf8")).version;
    assert.ok(names.length > 0);
    for (const name of names) {
        const { arguments: words, files, runs, expected, rule } = await readCase(name);
        assert.ok(typeof rule === "string" && rule.trim().length > 0, name);
        assert.equal(words[0], "build", name);
        assert.ok("tsonic.json" in files, name);
        for (const {
            arguments: [script],
        } of runs) {
            assert.ok(script in files || script === "out/start.mjs", name);
        }
        if (expected.result === "accepted") {
            assert.equal(expected.manifest.program, program, name);
        }
        for (const word of words) {
            if (/\.(?:ts|json)$/.test(word)) {
                assert.ok(word in files, name + " has no " + word);
            }
        }
        assert.match(expected.result, /^(?:accepted|refused|limited)$/, name);
        assert.equal(expected.runs?.length ?? 0, expected.result === "accepted" ? runs.length : 0, name);
        for (const [file, content] of Object.entries(files)) {
            if (file.endsWith(".ts") && typeof content === "string") {
                texts.add(bare(content));
            }
        }
    }
    for (const file of (await readdir("examples", { recursive: true })).filter(name => name.endsWith(".ts"))) {
        assert.ok(texts.has(bare(await readFile("examples/" + file, "utf8"))), "no case has examples/" + file);
    }
});

test("whole programs meet their current rules", async () => {
    const { summary, issues } = await compare("dist/start.mjs");
    assert.deepEqual(issues, [], summary);
});
