import "./ticket/proof.mjs";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join as pathOf } from "node:path";
import test from "node:test";
import { buildMojo, join, limited, scratch, memoryCheck, threadCheck } from "../support/build.mjs";
import { functions } from "../support/natives.mjs";
import { buildInstalled, emitInstalled, fixture, installed } from "../command/installed.mjs";
import { createOptions, emitMojo, externals, linkCallback, linkFunction, selectEntry } from "@tsonic/mojo";
import { checkedProgram, write } from "../support/program.mjs";

const blocks = pathOf(scratch("blocks"), "blocks.o"),
    optimized = ["-O3", "-Xlinker", blocks];
assert.equal(limited("cc", ["-O2", "-c", "test/support/blocks.c", "-o", blocks]).code, 0);

const { applications, printing, runApplication } = await import(
    new URL("../../../tests/programs/applications/run.mjs", import.meta.resolve("@tsonic/host/build"))
);

// The linked function of the shared printing declaration.
function withPrint(files) {
    const folder = scratch("sources");
    for (const [file, text] of Object.entries(files)) {
        write(folder, file, text);
    }
    write(folder, "console.mojo", readFileSync("test/programs/console.mojo"));
    return folder;
}

const fault = withPrint({ "console.ts": printing, "main.ts": readFileSync("test/programs/fault/main.ts", "utf8") });

function execute(program, inputs, options) {
    const counted = options === optimized;
    const { code, out, errors } = limited(
        program,
        inputs,
        counted ? { env: { ...process.env, TSONIC_BLOCKS: "1" } } : {},
        options,
    );
    const text = errors
        .split("\n")
        .filter(line => !line.includes("Crashpad"))
        .join("\n");
    const suffix = counted ? "blocks 0\n" : "";
    assert.ok(text.endsWith(suffix), text);
    return { code, output: out, errors: text.slice(0, text.length - suffix.length) };
}

test("a lost block is still reported after the wait for workers", () => {
    const folder = scratch("leak");
    write(
        folder,
        "leak.mojo",
        "from std.memory.alloc import unsafe_alloc\n\ndef main():\n    print(Int(unsafe_alloc[UInt8](1)))\n",
    );
    const program = buildMojo(join(folder, "leak.mojo"), optimized);
    const start = performance.now();
    const { code, errors } = limited(program, [], { env: { ...process.env, TSONIC_BLOCKS: "1" } });
    assert.equal(code, 0, errors);
    assert.ok(errors.endsWith("blocks 1\n"), errors);
    assert.ok(performance.now() - start >= 2000);
});

function builds(name, checkers, exercise) {
    for (const options of [["-O0"], optimized, ...checkers]) {
        const title =
            name + " " + (options.name ?? options.filter(part => part !== blocks && part !== "-Xlinker").join(" "));
        test(title, () => exercise(options));
    }
}

const memory = memoryCheck(),
    thread = threadCheck();

if (process.platform === "darwin") {
    test("the thread checker sees a race and a read after release", () => {
        const folder = scratch("control");
        write(folder, "control.mojo", readFileSync("test/programs/loops/control.mojo"));
        const program = buildMojo(join(folder, "control.mojo"), thread.flags);
        for (const [mode, issue] of [
            ["race", "data race"],
            ["released", "heap-use-after-free"],
        ]) {
            const { code, errors } = limited(program, [mode], {}, thread);
            assert.notEqual(code, 0, mode);
            assert.ok(errors.includes("WARNING: ThreadSanitizer: " + issue), errors);
        }
    });
}

async function installedProgram(name, files, inputs, options) {
    const program = await installed(name, files, options);
    return execute(program, inputs, options);
}

for (const name of applications) {
    builds(name, ["primes", "nulls"].includes(name) ? [] : [memory], options =>
        runApplication(name, (files, inputs) => installedProgram(name, files, inputs, options)),
    );
}

test("a detached reader keeps its process slot across return from main", async () => {
    const source = `import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { process, slot, spawn } from "common:threads";

class Stamp {
    readonly value: uint32;
    constructor(value: uint32) {
        this.value = value;
    }
}

function read(ready: Arc<Atomic<uint32>>): void {
    const held = slot<Stamp>(process, () => new Stamp(41));
    ready.value.store(held.value.value);
    while (ready.value.load() === 42) {
        if (held.value.value !== 42) {
            throw new Error("lost process root");
        }
    }
}

export function main(): void {
    const root = slot<Stamp>(process, () => new Stamp(42));
    const ready = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    const other = ready.clone();
    spawn(move(() => read(other)));
    while (ready.value.load() === 0) {}
    if (ready.value.load() !== root.value.value) {
        throw new Error("detached process slot identity");
    }
}
`;
    const entry = await emitInstalled("process-slot", { "main.ts": source });
    // The initializer determines the actual allocation width. An absent one produces undef.
    const ir = await buildInstalled(entry, ["-O3", "--emit", "llvm"]);
    const words = readFileSync(ir, "utf8").match(/^@tsonic\.platform\.process\.table\b.* = .*global .*$/gm);
    assert.equal(words?.length, 1);
    assert.match(words[0], /\[1 x i64\] zeroinitializer, align 8\b/);
    const program = await buildInstalled(entry, memory);
    assert.deepEqual(execute(program, [], memory), { code: 0, output: "", errors: "" });
});

builds("executor reservation on the caller and a worker", [], async options => {
    const source = `import { executor, Group, scope, slot, spawn } from "common:threads";
class Cell {
    readonly n: uint32;
    constructor(n: uint32) { this.n = n; }
}
function read(n: uint32): uint32 {
    return slot<Cell>(executor, () => new Cell(n)).value.n;
}
function child(): uint32 { return read(2) + read(3); }
export function main(): void {
    const first = read(1);
    scope((group: Group): void => {});
    scope((group: Group): void => {
        if (read(5) !== first) {
            throw new Error("wrong scope executor");
        }
    });
    let failed = false;
    try {
        scope((group: Group): void => {
            if (read(6) === first) {
                throw new Error("scope failure");
            }
        });
    } catch (error) {
        failed = error.message === "scope failure";
    }
    const worker = spawn<uint32>(child);
    const result = move(worker).join();
    if (!failed || first !== 1 || result !== 4 || read(4) !== 1) {
        throw new Error("wrong executor slot");
    }
}
`;
    const outcome = await installedProgram("executor-slot", { "main.ts": source }, [], options);
    assert.deepEqual(outcome, { code: 0, output: "", errors: "" });
});

// The installed program driver owns task completion and diagnostics.
const programs = [
    ["status", 3, [memory]],
    ["closing", 1, [memory]],
    ["early", 1, []],
    ["fault", 1, []],
    ["tasks", 0, [memory, thread]],
    ["latefault", 1, [memory]],
    ["handler", 1, [memory]],
    ["cleanup", 1, [memory]],
    ["loops", 1, [memory, thread]],
];

for (const [name, code, checkers] of programs) {
    builds(name, checkers, async options => {
        const folder = "test/programs/" + name;
        const errors = existsSync(join(folder, "error.txt")) ? readFileSync(join(folder, "error.txt"), "utf8") : "";
        const output = readFileSync(join(folder, "expected.txt"), "utf8");
        assert.deepEqual(await installedProgram(name, fixture(name), [], options), {
            code,
            output,
            errors,
        });
    });
}

// A signal with no sender remains pending. Put the deadline on the native
// process inside the normal test limits, never on the supervisor.
builds("stuck", [memory], async options => {
    const folder = "test/programs/stuck";
    const program = await installed("stuck", fixture("stuck"), options);
    const observe = `
        const { spawnSync } = require("node:child_process");
        const child = spawnSync(process.argv[1], [], { timeout: 1500, killSignal: "SIGKILL" });
        process.stdout.write(child.stdout);
        process.stderr.write(child.stderr);
        if (child.error?.code !== "ETIMEDOUT" || child.signal !== "SIGKILL") process.exitCode = 1;
    `;
    const result = limited(process.execPath, ["--input-type=commonjs", "-e", observe, program]);
    assert.deepEqual(result, {
        code: 0,
        out: readFileSync(join(folder, "expected.txt"), "utf8"),
        errors: readFileSync(join(folder, "error.txt"), "utf8"),
    });
});

test("a function without a link is refused at its first use", () => {
    const folder = fault,
        program = checkedProgram(folder, { functions });
    const { project, diagnostic } = emitMojo(program, createOptions());
    assert.equal(project, null);
    assert.equal(diagnostic.code, "MOJO_LINK");
    assert.match(diagnostic.message, /^No link for /);
    const start = readFileSync(pathOf(folder, "main.ts"), "utf8").indexOf("print(");
    assert.deepEqual({ ...diagnostic.site }, { instance: "app", source: "main", start });
});

test("a selection error in the options has no source site", () => {
    const options = createOptions();
    selectEntry(options, 0);
    const { project, diagnostic } = emitMojo(checkedProgram(fault, { functions }), options);
    assert.equal(project, null);
    assert.equal(diagnostic.code, "MOJO_EXPORT");
    assert.equal(diagnostic.site, null);
});

test("a caller must select at least one existing library entry", () => {
    const at = scratch("selection");
    write(at, "main.ts", "export function first(): int32 { return 1; }");
    const library = checkedProgram(at, { library: true });
    for (const [entries, reason] of [
        [[], /Nothing of the library/],
        [[1], /index 0\. The selected position belongs to another program/],
        [[0, 0], /index 1 in main\.ts\. Several selected functions are exported as first$/],
    ]) {
        const options = createOptions();
        for (const entry of entries) {
            selectEntry(options, entry);
        }
        const { project, diagnostic } = emitMojo(library, options);
        assert.equal(project, null);
        assert.equal(diagnostic.code, "MOJO_EXPORT");
        assert.match(diagnostic.message, reason);
        assert.equal(diagnostic.site, null);
    }
});

test("a native function needs one link and callbacks on function inputs", () => {
    const program = checkedProgram(fault, { functions });
    const [site] = externals(program.program);
    for (const [input, reason] of [
        [null, /Two links/],
        [1, /Missing callback input/],
        [0, /Expected a function input/],
    ]) {
        const options = createOptions();
        linkFunction(options, site.id, "console", "", "line");
        if (input === null) {
            linkFunction(options, site.id, "console", "", "line");
        } else {
            linkCallback(options, input, "console", "Sink");
        }
        const { project, diagnostic } = emitMojo(program, options);
        assert.equal(project, null);
        assert.equal(diagnostic.code, "MOJO_LINK");
        assert.match(diagnostic.message, reason);
        assert.equal(diagnostic.site.start, readFileSync(pathOf(fault, "main.ts"), "utf8").indexOf("print("));
    }
});

function background(source) {
    return fixture("background", 'import { print, sleep } from "./later.js";\n' + source);
}

builds("background work outlives main and can start more work", [memory], async options => {
    const folder = background(`import { drop } from "lang:classes";

        class Result { @drop end(this: mut<Result>): void { print("released"); } }
        async function child(): Task<void> { await sleep(2); print("child"); }
        async function save(): Task<Result> { print("begin"); await sleep(1); print("saved"); child(); return new Result(); }
        export function main(): void { save(); print("end"); }
    `);
    assert.deepEqual(await installedProgram("background", folder, [], options), {
        code: 0,
        output: "begin\nend\nsaved\nreleased\nchild\n",
        errors: "",
    });
});

builds("a background error after main is uncaught", [memory], async options => {
    const folder = background(`
        async function save(): Task<void> { await sleep(1); throw new Error("background failed"); }
        export function main(): void { save(); print("end"); }
    `);
    const answer = await installedProgram("background", folder, [], options);
    assert.equal(answer.code, 1, answer.errors);
    assert.equal(answer.output, "end\n");
    assert.match(answer.errors, /^Error: background failed/);
});

builds("an executor can hand off already finished tasks", [memory], async options => {
    const folder = background(`
        async function ready(): Task<int32> { return 1; }
        export function main(): void { for (let i: int32 = 0; i < 10000; i += 1) ready(); }
    `);
    assert.deepEqual(await installedProgram("background", folder, [], options), { code: 0, output: "", errors: "" });
});

test("a forwarded background task reports each failure exactly once", async () => {
    const cases = new URL("../test/cases/", import.meta.resolve("@tsonic/host/build"));
    const { readFileOfCases, projectOf } = await import(new URL("read.mjs", cases));
    const rows = await readFileOfCases(new URL("corpus/", cases), "concurrency/async/background");
    const programs = rows.filter(({ content }) => content.name.startsWith("forward-"));
    assert.equal(programs.length, 6);
    for (const { content } of programs) {
        const files = { "main.ts": projectOf(content).modules[0].text };
        const answer = await installedProgram("forward", files, [], optimized);
        const expected = content.name === "forward-success" ? 0 : 1;
        assert.equal(answer.code, expected, content.name + "\n" + answer.errors);
        assert.equal(answer.errors.match(/^Error: forwarded failure/gm)?.length ?? 0, expected, content.name);
    }
});

builds("a failure between two field moves ends each part in order", [memory], async options => {
    const folder = background(`import { drop } from "lang:classes";
        class Ticket {
            name: string;
            constructor(name: string) { this.name = name; }
            @drop end(this: mut<Ticket>): void { print(this.name); }
        }
        class Pair {
            first: Ticket;
            second: Ticket;
            constructor() { this.first = new Ticket("first"); this.second = new Ticket("second"); }
        }
        function finish(item: owned<Ticket>): void { print("use"); }
        function between(fail: boolean): void { if (fail) throw new Error("stop"); }
        function send(fail: boolean): void {
            const { first, second } = new Pair();
            finish(move(first));
            between(fail);
            finish(move(second));
        }
        export function main(): void {
            try { send(true); } catch (e) { print("caught"); }
            send(false);
        }
    `);
    assert.deepEqual(await installedProgram("split-failure", folder, [], options), {
        code: 0,
        output: "use\nfirst\nsecond\ncaught\nuse\nfirst\nuse\nsecond\n",
        errors: "",
    });
});
