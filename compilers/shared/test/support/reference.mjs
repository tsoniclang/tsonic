// node test/support/reference.mjs REPOSITORY OUT [--against OLD] [--target js|mojo|rust|csharp] [--set shared|generated|libraries]
// node test/support/reference.mjs --saved NEW REPORT --against OLD    compares two captures without loading any compiler.
// Use built compiler APIs and commands in REPOSITORY. OUT must be outside the repository.
// For library clients set TSONIC_{MOJO,RUST,CSHARP}_COMMAND to each JS-hosted command and TSONIC_MOJO
// to the Mojo installation's executable. Supply the prepared C# runtime via TSONIC_CSHARP_RUNTIME.
// npm dependencies, Cargo's offline cache and the .NET SDK must already be available.
// Each target/set has an index, SHA-256 checksums, compressed program texts, an exit list and a difference report.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { gzipSync, gunzipSync } from "node:zlib";

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        target: { type: "string" },
        set: { type: "string" },
        against: { type: "string" },
        saved: { type: "boolean" },
    },
});
assert.equal(positionals.length, 2, "Give the repository root and an output directory");
const [root, out] = positionals.map(path => resolve(path));
const load = (...parts) => import(pathToFileURL(join(root, ...parts)));
const cases = file => load("compilers/shared", "test/cases", file + ".mjs");
if (values.saved) {
    assert.ok(values.against, "--saved needs --against OLD");
}
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const json = value => JSON.stringify(value, (_, v) => (typeof v === "bigint" ? String(v) : v));
const read = file => readFileSync(file, "utf8");
const write = (file, text) => writeFileSync(file, text, { flag: "wx" });

function firstDifference(old, current) {
    let i = 0;
    while (i < old.length && old[i] === current[i]) {
        ++i;
    }
    const line = old.slice(0, i).split("\n").length;
    const start = i === 0 ? 0 : old.lastIndexOf("\n", i - 1) + 1;
    const excerpt = text => text.slice(Math.max(start, i - 50), i + 100);
    return { line, column: i - start + 1, before: excerpt(old), after: excerpt(current) };
}

function previous(folder, baseline) {
    const summary = JSON.parse(read(join(folder, "summary.json")));
    if (baseline) {
        assert.equal(summary.errors, 0, "Incomplete reference " + folder);
    } else if (summary.errors) {
        process.exitCode = 1;
    }
    const entries = read(join(folder, "index.jsonl"));
    assert.equal(digest(entries), summary.index);
    const rows = entries
        .trimEnd()
        .split("\n")
        .map(line => JSON.parse(line));
    const map = new Map(rows.map(row => [row.name, row]));
    assert.equal(map.size, summary.programs);
    return map;
}

function restore(folder, row) {
    assert.match(row.archive, /^programs\/\d+\.json\.gz$/);
    const bytes = readFileSync(join(folder, row.archive));
    assert.equal(digest(bytes), row.sha256, row.name);
    return JSON.parse(gunzipSync(bytes));
}

function compare(folder, counts, name, before, after) {
    const old = new Map(before?.files ?? []),
        current = new Map(after?.files ?? []);
    const exits = [...new Set([...(before?.exits ?? []), ...(after?.exits ?? [])])];
    const report = row => appendFileSync(join(folder, "differences.jsonl"), json({ name, exits, ...row }) + "\n");
    const equal = [];
    for (const path of new Set([...old.keys(), ...current.keys()])) {
        const a = old.get(path),
            b = current.get(path);
        if (a === b) {
            equal.push(path);
            continue;
        }
        const kind = a === undefined ? "added" : b === undefined ? "removed" : "changed";
        counts[kind]++;
        report({ path, kind, ...firstDifference(a ?? "", b ?? "") });
    }
    counts.equal += equal.length;
    if (equal.length) {
        appendFileSync(join(folder, "equal.jsonl"), json({ name, files: equal }) + "\n");
    }
    if (json(before?.result) !== json(after?.result)) {
        counts.outcomes++;
        report({ kind: "outcome", before: before?.result, after: after?.result });
    }
}

function compareAll(folder, baseline, candidate) {
    const old = previous(baseline, true),
        current = previous(candidate, false);
    const counts = { equal: 0, added: 0, removed: 0, changed: 0, outcomes: 0 };
    for (const file of ["equal.jsonl", "differences.jsonl"]) {
        write(join(folder, file), "");
    }
    for (const [name, row] of current) {
        const before = old.has(name) ? restore(baseline, old.get(name)) : undefined;
        compare(folder, counts, name, before, restore(candidate, row));
        old.delete(name);
    }
    for (const [name, row] of old) {
        compare(folder, counts, name, restore(baseline, row));
    }
    write(join(folder, "comparison.json"), json(counts) + "\n");
    console.log(folder, counts);
    if (counts.changed || counts.removed || counts.added || counts.outcomes) {
        process.exitCode = 1;
    }
}

function recorder(folder) {
    mkdirSync(folder);
    mkdirSync(join(folder, "programs"));
    const index = join(folder, "index.jsonl");
    for (const file of ["index.jsonl", "exits.jsonl"]) {
        write(join(folder, file), "");
    }
    const counts = { programs: 0, files: 0, errors: 0, diagnostics: 0 };
    const names = new Set();
    let id = 0;
    function store(record) {
        const archive = "programs/" + id++ + ".json.gz";
        const hashes = Object.create(null);
        for (const [path, text] of record.files) {
            assert.equal(typeof text, "string", path);
            assert.ok(!Object.hasOwn(hashes, path), "duplicate file " + path);
            hashes[path] = digest(text);
        }
        const bytes = gzipSync(json(record), { level: 1 });
        write(join(folder, archive), bytes);
        return { archive, sha256: digest(bytes), hashes, exits: record.exits, result: record.result };
    }
    function add(name, row) {
        assert.ok(!names.has(name), "duplicate program " + name);
        names.add(name);
        counts.programs++;
        counts.files += Object.keys(row.hashes).length;
        if (row.result.error) {
            counts.errors++;
        }
        if (row.result.diagnostic) {
            counts.diagnostics++;
        }
        appendFileSync(index, json({ name, ...row }) + "\n");
        if (row.exits.length) {
            appendFileSync(join(folder, "exits.jsonl"), json({ name, ...row }) + "\n");
        }
    }
    function finish() {
        assert.ok(counts.files && counts.programs === id, "incomplete capture");
        write(join(folder, "summary.json"), json({ ...counts, index: digest(read(index)) }) + "\n");
        console.log(folder, counts);
        if (counts.errors) {
            process.exitCode = 1;
        }
    }
    return { store, add, finish };
}

// Keep source with each output. These are conservative search hints for manual review, not a second flow analysis.
function exits(text) {
    const labels = [];
    if (/\bfinally\b/.test(text)) {
        labels.push("finally");
    }
    if (/\bcatch\b/.test(text)) {
        labels.push("catch");
    }
    if (/\b(?:yield|Sequence|close|started)\b/.test(text)) {
        labels.push("close");
    }
    if (/@drop|\b(?:Task|Sequence|release)\b/.test(text) && /\b(?:throw|fail|bad|finally)\b/.test(text)) {
        labels.push("possible failing release");
    }
    return labels;
}

function record(project, output) {
    const sources = project.modules.map(row => [row.path, row.text ?? Buffer.from(row.bytes).toString()]);
    const hints = exits(sources.map(([, text]) => text).join("\n"));
    const { files = [], declarations = [], ...result } = output;
    return { sources, exits: hints, result, files: [...files, ...declarations].map(({ path, text }) => [path, text]) };
}

async function backend(target) {
    const { compiler } = await cases("current");
    const repo = "compilers/" + target;
    const support = name => load(repo, "test/support", name + ".mjs");
    const adapter = await support("adapter");
    const api = target === "csharp" ? await adapter.engine() : await load(repo, "dist/index.js");
    const select = target === "mojo" ? (await support("target")).targetFiles : project => project;
    const cs = target === "csharp" ? adapter.adapter(api) : null;
    const mojo = target === "mojo" ? await support("boundary") : null;
    const rust = target === "rust" ? await support("boundary/links") : null;
    function emit(program, positions) {
        if (cs) {
            return cs.selected(program, positions, false);
        }
        const options = target === "js" ? api.createOptions(false) : api.createOptions();
        for (const position of positions) {
            api.selectEntry(options, position);
        }
        if (mojo) {
            if (api.externals(program).some(row => row.id === adapter.turn)) {
                adapter.linkTurn(options);
            }
            mojo.linkBoundary(program, options);
            return api.emitMojo(program, options);
        }
        if (rust) {
            rust.boundary(program, options);
            return api.emitRust(program, options);
        }
        adapter.links(program, options);
        return api.emitJavaScript(program, options);
    }
    const base = compiler(api, null);
    function prepare(source) {
        return base.prepare(select(source));
    }
    async function output(project, calls, program) {
        const entries = api.programEntries(program);
        if (cs && calls) {
            const actual = await compiler(api, cs.emit).emit(project, calls, program);
            return actual.failed ? { diagnostic: actual.failed } : actual;
        }
        const [instance, module] = project.roots[0] ?? [];
        const root = api.programModules(program).findIndex(row => row.instance === instance && row.module === module);
        const positions = [...entries.keys()].filter(
            i => !calls || (entries[i].root === root && calls.some(row => row.call === entries[i].name)),
        );
        const { project: emitted, diagnostic, internal } = emit(program, positions);
        if (internal) {
            throw internal.cause;
        }
        if (emitted) {
            return emitted;
        }
        return { diagnostic };
    }
    return { prepare, check: project => prepare(project).outcome, output };
}

async function capture(engine, project, program, calls) {
    try {
        return record(project, await engine.output(project, calls, program));
    } catch (error) {
        return record(project, { error: String(error) });
    }
}

async function shared(engine, log) {
    const { readCases } = await cases("read");
    const { found } = await cases("comparison/judge");
    for (const { name, content } of await readCases()) {
        const { project, program, outcome, differences } = found(engine, content);
        const data = program ? await capture(engine, project, program, content.calls) : record(project, { outcome });
        if (differences.length) {
            data.result.error = differences;
        }
        log.add(name, log.store(data));
    }
}

// The same suspended-task fixture as the target tests. The default fixture closes a sequence.
const closing = {
    start: 'async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }',
    close: "const t = start();",
    await: () => "",
};
const tasks = {
    modules: { turn: true },
    source: `import { later as none } from "./turn";
async function fail(id: owned<int32>): Task<void> { try { await none(); } finally { throw new Error(\`\${id}\`); } }
async function wait(log: owned<Shared<Log>>, id: owned<int32>, bad: owned<boolean>): Task<void> {
    try { await none(); } finally { note(log, id); if (bad) throw new Error(\`\${id}\`); }
}
class Wait { task: Task<void>; constructor(log: owned<Shared<Log>>, id: int32, bad: boolean) { this.task = wait(move(log), id, bad); } }`,
};

const generator = name => cases("generated/" + name);

// runSet hands the complete set of named outputs to runAll. Stop there, before any execution or model comparison.
async function generated(engine, log) {
    async function group(name, generate) {
        const done = Symbol(name);
        let refused = 0;
        const tool = {
            prepare(project) {
                const checked = engine.prepare(project);
                if (!checked.program) {
                    log.add(name + "/refused/" + refused++, log.store(record(project, { outcome: checked.outcome })));
                }
                return checked;
            },
            async emit(project, calls, program) {
                return log.store(await capture(engine, project, program, calls));
            },
        };
        function runAll(rows) {
            for (const row of rows) {
                log.add(name + "/" + row.name, row.output);
            }
            console.log(name, rows.length, "emissions,", refused, "refusals");
            throw done;
        }
        try {
            await generate(tool, { runAll });
        } catch (error) {
            if (error === done) {
                return;
            }
            throw error;
        }
        throw Error("No emission batch for " + name);
    }
    const { compareForms } = await generator("forms/programs");
    const { compareReleases } = await generator("releases");
    const { chains, compareChains, compareTrees } = await generator("chains");
    for (const [kind, fixture] of [["sequence"], ["task", tasks]]) {
        await group(kind + "/forms", (c, o) => compareForms(c, 40, o, fixture && closing));
        await group(kind + "/releases", (c, o) => compareReleases(c, 80, o, fixture));
        for (const n of [null, 200]) {
            await group(kind + "/chains/" + (n ?? "default"), (c, o) => compareChains(c, chains, o, fixture, n));
        }
        await group(kind + "/trees", (c, o) => compareTrees(c, 40, o, fixture));
    }
    await group("constants", (await generator("constants")).compareConstants);
    await group("unions", (await generator("unions")).compareUnions);
    const { compareCombinations } = await generator("combinations");
    for (const thread of [false, true]) {
        await group("combinations/" + thread, (c, o) => compareCombinations(c, thread, o));
    }
    const { inputs } = await generator("inputs");
    for (const count of [40, 300]) {
        await group("inputs/" + count, (c, o) => inputs(c, { count, start: 1 }, o));
    }
    await otherGenerators(group);
}

async function otherGenerators(group) {
    const { checkConditions, conditions } = await generator("conditions");
    for (const row of conditions({ count: 400, step: 97, first: 0 })) {
        await group("conditions/" + row[0], (c, o) => checkConditions(c, row, o));
    }
    const { groups, runPairs } = await generator("pairs");
    for (const row of groups({ from: 0 })) {
        await group("pairs/" + row[0], (c, o) => runPairs(c, row, true, o));
    }
    const { givenAway } = await generator("given-away");
    await group("given-away", (c, o) => givenAway(c, 8, o));
    const { numberBounds } = await generator("number-bounds");
    await group("number-bounds", (c, o) => numberBounds(c, { every: 9, from: 0, count: 60 }, o));
    const { compareNumbers, bytePairs, rounding, powers, integer } = await generator("numeric");
    const number = sample => group("numeric/" + sample.name, (c, o) => compareNumbers(c, sample, o));
    await number(rounding());
    for (const signed of [true, false]) {
        await number(bytePairs(signed));
        for (const width of [8, 16, 32, 64]) {
            await number(integer(width, signed));
            await number(powers(width, signed));
        }
    }
    const { bodies } = await generator("bodies");
    await group("bodies", (c, o) => bodies(c, { seed: 1, count: 1000 }, o));
    const { knownArms } = await generator("known-arms");
    await group("known-arms", (c, o) => knownArms(c, 4000, o));
    await group("written", (await generator("written")).writtenComparisons);
}

function rustClient(folder, id) {
    const runtime = process.env.TSONIC_RUST_RUNTIME ?? join(root, "compilers/rust/dist/runtime");
    cpSync(runtime, join(folder, "node_modules/@tsonic/rust/runtime"), { recursive: true });
    const crate = id.endsWith("-native") ? id : "tsonic-" + id;
    const features = {
        "node-native": [
            "url",
            "util",
            "readline",
            "sockets",
            "crypto",
            "dns",
            "dgram",
            "net",
            "http",
            "http2",
            "zlib",
            "worker_threads",
        ],
        "globals-native": ["fetch", "websocket"],
    };
    write(
        join(folder, "Cargo.toml"),
        `[package]
name = "app"
version = "0.1.0"
edition = "2024"
rust-version = "1.98.1"
[[bin]]
name = "app"
path = "out/rust/main.rs"
[dependencies]
tsonic_runtime = { path = "node_modules/@tsonic/rust/runtime" }
${crate} = { path = "node_modules/@tsonic/${id}", features = ${json(features[id] ?? [])} }
`,
    );
    execFileSync("cargo", ["generate-lockfile", "--offline"], { cwd: folder });
}

function csharpClient(folder, id) {
    write(
        join(folder, "app.csproj"),
        `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net11.0</TargetFramework>
    <Nullable>enable</Nullable>
    <AllowUnsafeBlocks>true</AllowUnsafeBlocks>
    <Features>$(Features);runtime-async=on</Features>
  </PropertyGroup>
  <ItemGroup>
    <Compile Remove="node_modules/**/*.cs" />
    <ProjectReference Include="node_modules/@tsonic/${id}/${id}.csproj" />
  </ItemGroup>
</Project>
`,
    );
    execFileSync("dotnet", ["restore", "-v:q"], { cwd: folder });
}

async function install(folder, target, provider) {
    const { name, version, files } = JSON.parse(read(join(provider, "package.json")));
    const id = name.slice("@tsonic/".length);
    mkdirSync(join(folder, "src"), { recursive: true });
    write(join(folder, "tsonic.json"), json({ main: "src/main.ts", targets: [target] }));
    if (target === "mojo") {
        const { environment } = await load("compilers/mojo/test/support/environment.mjs");
        environment(folder, [{ name, version, tsonic: provider, fixture: true }]);
        return;
    }
    write(join(folder, "package.json"), json({ private: true, type: "module", dependencies: { [name]: version } }));
    // Source checkouts omit the native binaries that prepack adds. Only the compiler inputs are needed.
    for (const path of ["package.json", ...files]) {
        if (existsSync(join(provider, path))) {
            cpSync(join(provider, path), join(folder, "node_modules", name, path), { recursive: true });
        }
    }
    if (target === "rust") {
        rustClient(folder, id);
    }
    if (target === "csharp") {
        csharpClient(folder, id);
    }
}

function libraryRoot(name) {
    if (name === "globals") {
        return join(root, "libs/modules/js");
    }
    if (name === "node") {
        return join(root, "libs/modules/node");
    }
    return join(root, "libs/packages", name);
}

function libraryCases(name) {
    const source = join(libraryRoot(name), "test/cases");
    if (name === "simd") {
        return ["lanes.ts", "values.ts"].map(file => [file, read(join(root, "libs/packages/simd/test", file))]);
    }
    return readdirSync(source, { recursive: true })
        .filter(file => file.endsWith(".ts"))
        .sort()
        .map(file => [file, read(join(source, file))]);
}

function emitClient(folder, target, command, source) {
    writeFileSync(join(folder, "src/main.ts"), source);
    try {
        execFileSync(process.execPath, [command, "build"], { cwd: folder, stdio: "pipe", timeout: 180000 });
    } catch (error) {
        if (error.signal || error.status === null) {
            throw error;
        }
        return { error: String(error.stderr) + String(error.stdout) };
    }
    const output = join(folder, "out", target);
    const files = readdirSync(output, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => join(entry.parentPath, entry.name).slice(output.length + 1))
        .sort();
    assert.ok(files.length > 0, folder);
    return { files: files.map(path => ({ path, text: read(join(output, path)) })) };
}

async function libraries(target, log, folder) {
    const command =
        target === "js"
            ? join(root, "compilers/js/dist/start.mjs")
            : process.env["TSONIC_" + target.toUpperCase() + "_COMMAND"];
    assert.ok(command && existsSync(command), "Set the absolute command path for " + target);
    for (const name of ["globals", "node", "json", "memory", "pointers", "simd"]) {
        const module = name === "globals" || name === "node";
        const provider = module ? join(libraryRoot(name), target === "js" ? "js" : "native") : libraryRoot(name);
        const client = join(folder, "clients", name);
        const config = JSON.parse(read(join(provider, "tsonic.json")));
        const programs = libraryCases(name),
            supported = config.targets.includes(target);
        assert.ok(programs.length);
        if (supported) {
            await install(client, target, provider);
        }
        const arena = name === "pointers" ? read(join(provider, "test/arena.ts")) : null;
        if (supported && arena) {
            write(join(client, "src/arena.ts"), arena);
        }
        for (const [path, text] of programs) {
            const modules = [{ path: "src/main.ts", text }];
            if (arena) {
                modules.push({ path: "src/arena.ts", text: arena });
            }
            const result = supported ? emitClient(client, target, command, text) : { unsupported: config.targets };
            log.add(name + "/" + path, log.store(record({ modules }, result)));
        }
        console.log(name, programs.length, supported ? "clients" : "unsupported");
    }
}

function selected(value, choices) {
    if (value === undefined) {
        return choices;
    }
    assert.ok(choices.includes(value), "Expected one of " + choices.join(", "));
    return [value];
}

const sets = selected(values.set, ["shared", "generated", "libraries"]);
for (const target of selected(values.target, ["js", "mojo", "rust", "csharp"])) {
    const engine = !values.saved && sets.some(set => set !== "libraries") ? await backend(target) : null;
    mkdirSync(join(out, target), { recursive: true });
    for (const set of sets) {
        const folder = join(out, target, set);
        const baseline = values.against && resolve(values.against, target, set);
        if (values.saved) {
            mkdirSync(folder);
            compareAll(folder, baseline, join(root, target, set));
            continue;
        }
        const log = recorder(folder);
        if (set === "libraries") {
            await libraries(target, log, folder);
        }
        if (set === "shared") {
            await shared(engine, log);
        }
        if (set === "generated") {
            await generated(engine, log);
        }
        log.finish();
        if (baseline) {
            compareAll(folder, baseline, folder);
        }
    }
}
