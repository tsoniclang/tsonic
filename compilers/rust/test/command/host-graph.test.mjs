import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCommand } from "../../build/bootstrap.mjs";
import test from "node:test";
import { commandPackage } from "../../build/command-package.mjs";
import { executable, supplyRuntime } from "./cli.mjs";

const json = file => JSON.parse(readFileSync(file, "utf8"));
const libs = process.env.TSONIC_LIBS;
const run = (cwd, command, ...args) => execFileSync(command, args, { cwd, timeout: 180000 });

test("only explicit staging selects the service reader", async () => {
    const dir = mkdtempSync(join(tmpdir(), "rust command ordinary "));
    await commandPackage(dir);
    assert.equal(json(join(dir, "tsonic.json")).main, "src/backend/command/main.ts");
    assert.equal(existsSync(join(dir, "src/backend/command/reader.ts")), false);
});

function supplier(dir) {
    const packages = join(dir, "node_modules/@tsonic");
    const write = (file, text) => writeFileSync(join(dir, file), text);
    mkdirSync(join(dir, "src"));
    mkdirSync(join(packages, "rust"), { recursive: true });
    cpSync("dist/runtime", join(packages, "rust/runtime"), { recursive: true });
    supplyRuntime(dir);
    sourceFiles(write);
    run(dir, "cargo", "generate-lockfile", "--offline");
}

function invalidImports(dir, cli) {
    const probes = [
        'import { getrusage } from "libc"; class rusage { field: int32; constructor() { this.field = 0; } } ' +
            "export function main(): void { let row = new rusage(); unsafe(() => getrusage(0, row)); }",
        'import { getuid } from "libc"; export function main(): int32 { return unsafe(() => getuid()); }',
        'import { getuid } from "libc"; export function main(): void { getuid(); }',
    ];
    for (const source of probes) {
        writeFileSync(join(dir, "src/main.ts"), source);
        assert.throws(
            () => run(dir, process.execPath, join(cli, "out/js/start.mjs"), "build"),
            error => {
                const message = String(error.stdout) + String(error.stderr);
                assert.match(message, /src\/main\.ts:1:\d+ [A-Z]+\d+/);
                assert.doesNotMatch(message, /Missing native file|Cargo\.toml|LINK07|INTERNAL/);
                return true;
            },
        );
    }
}

function sourceFiles(write) {
    const exports = {
        "src/main.ts": ["pair", "guard", "architecture", "stamp", "seconds", "Report", "Detail", "Kind"],
    };
    exports["src/thread.ts"] = ["launch"];
    write(
        "src/thread.ts",
        `import { Builder } from "std::thread";
export function launch(source: int32): void { const pid = source;
    new Builder().spawn(move((): int32 => pid));
    new Builder().spawn(() => true);
}
`,
    );
    if (process.platform === "linux" && process.arch === "x64") {
        exports["src/priority.ts"] = ["priority"];
        exports["src/lookup.ts"] = ["owner"];
        exports["src/command.ts"] = ["prepareChild"];
        write(
            "src/command.ts",
            `import { Command } from "std::process";
import { prepare } from "platform:native";
export function prepareChild(): void {
    let command = new Command("true");
    unsafe(() => prepare(command, -1, false));
}
`,
        );
        write(
            "src/lookup.ts",
            `import { getuid as identity } from "libc";
export function owner(): uint32 { return unsafe(() => identity()); }
`,
        );
        write(
            "src/priority.ts",
            `import { SYS_getpriority, syscall } from "libc";
export function priority(pid: int32): int64 {
    return unsafe(() => syscall(SYS_getpriority, 0, pid));
}
`,
        );
    }
    write("tsonic.json", JSON.stringify({ targets: { rust: { exports } } }));
    write(
        "Cargo.toml",
        `[package]
name="probe"
version="0.3.0"
edition="2024"
[lib]
path="out/rust/lib.rs"
[dependencies]
tsonic_runtime={path="node_modules/@tsonic/rust/runtime"}
libc="0.2"
platform_rust={path="node_modules/@tsonic/platform-rust"}
`,
    );
    write(
        "src/main.ts",
        `import { getuid, time } from "libc";
import { id } from "std::process";
import { ARCH } from "std::env::consts";
import { FailureReport, HostFailure, type HostKind } from "common:failure";
export type Report = FailureReport;
export type Detail = HostFailure;
export type Kind = HostKind;
export function architecture(): string { return ARCH(); }
export function seconds(): int64 { return unsafe(() => time(null)); }
export class Stamp implements Copy {
    readonly id: uint32;
    constructor(id: uint32) { this.id = id; }
}
export function stamp(): Stamp { return new Stamp(7); }
export type Pair = { owner: uint32, pid: uint32 };
export function pair(): Pair { return { owner: unsafe(() => getuid()), pid: id() }; }
export function guard(n: uint32): uint32 { if (n === 0) throw new Error("zero"); return n; }
`,
    );
}

test(
    "the reader sees native signatures and shared type ids in the emitting compiler",
    {
        skip: libs ? false : "Set TSONIC_LIBS to the matching library source for the service integration test",
    },
    async () => {
        const dir = mkdtempSync(join(tmpdir(), "rust command service "));
        const cli = join(dir, "compiler");
        const compiler = await buildCommand(cli, join(libs, "host/src/index.ts"));
        supplier(dir);
        const path = join(dir, "out/rust/host-graph.json");
        run(dir, process.execPath, await executable(), "build");
        assert.equal(existsSync(path), false);
        run(dir, process.execPath, compiler, "build");
        const graph = json(path);
        assert.equal(Object.hasOwn(graph, "failurePlan"), false);
        const { operations, shapes, aliases } = graph;
        if (process.platform === "linux" && process.arch === "x64") {
            assert.equal(operations.find(row => row.name === "priority").inputs.length, 1);
            assert.ok(operations.some(row => row.name === "owner"));
            const root = readFileSync(join(dir, "out/rust/lib.rs"), "utf8");
            assert.match(root, /&mut crate::tsonic_types::Command,[^}]+platform_rust::prepare\(/);
            assert.match(readFileSync(join(dir, "out/rust/lib.rs"), "utf8"), /libc::getuid\(\)/);
            assert.match(readFileSync(join(dir, "out/rust/lib.rs"), "utf8"), /libc::syscall\([^,]+, [^,]+, [^,)]+\)/);
        }
        const emitted = readFileSync(join(dir, "out/rust/lib.rs"), "utf8");
        assert.match(emitted, /impl FnOnce\(\) -> i32 \+ Send \+ 'static/);
        assert.match(emitted, /impl FnOnce\(\) -> bool \+ Send \+ 'static/);
        const bodies = join(dir, "out/rust/tsonic_program");
        const code = readdirSync(bodies)
            .map(file => readFileSync(join(bodies, file), "utf8"))
            .join("\n");
        assert.match(code, /let environment = [^;]+; move \|\| /);
        assert.doesNotMatch(code, /&raw mut \(\*environment\d+\)\.field/);
        assert.match(
            emitted,
            /\.map_or\(core::ptr::null_mut\(\), \|p\| p\.as_ptr\(\)\.cast\(\)\)[^}]*libc::time\(input0\)/,
        );
        assert.match(emitted, /Text::from\([^;]*std::env::consts::ARCH\b/);
        assert.doesNotMatch(emitted, /std::env::consts::ARCH\(/);
        assert.doesNotMatch(emitted, /mod tsonic_driver|tsonic_runtime::start::require\(/);
        const privateNames = [
            "enter",
            "stop",
            "port",
            "post",
            "run",
            "current",
            "subscribe",
            "cancel",
            "microtask",
            "uncaught",
            "worker",
        ];
        assert.ok(!operations.some(row => privateNames.includes(row.name)));
        const pair = operations.find(row => row.name === "pair");
        const guard = operations.find(row => row.name === "guard");
        assert.equal(guard.fails, true);
        assert.equal(guard.inputs[0].type, guard.result.type);
        const record = shapes.find(shape => shape.id === pair.result.type);
        assert.deepEqual(
            record.parts.map(part => part.name),
            ["owner", "pid"],
        );
        assert.ok(record.parts.every(part => part.type === guard.result.type));
        assert.equal(aliases.find(alias => alias.name === "Pair").type, record.id);
        assert.equal(new Set(shapes.map(shape => shape.id)).size, shapes.length);
        const byId = id => shapes.find(shape => shape.id === id);
        assert.equal(byId(guard.result.type).implicit, false);
        assert.equal(byId(operations.find(row => row.name === "stamp").result.type).implicit, true);
        const named = name => byId(aliases.find(alias => alias.name === name).type);
        const report = named("Report");
        const detail = named("Detail");
        const kind = named("Kind");
        const optional = byId(report.parts.find(part => part.name === "detail").type);
        assert.ok(optional.parts.some(part => part.type === detail.id));
        assert.equal(detail.parts.find(part => part.name === "kind").type, kind.id);
        const kinds = kind.parts.map(part => byId(part.type).label);
        assert.ok(kinds.includes("PermissionDenied"));
        assert.ok(kinds.includes("Other"));
        assert.equal(new Set(kinds).size, kinds.length);
        assert.deepEqual(
            detail.parts.map(part => part.name),
            ["kind", "nativeCode"],
        );
        for (const item of shapes) {
            for (const part of item.parts) {
                assert.ok(shapes.some(shape => shape.id === part.type));
            }
        }
        application(dir, cli);
        suspension(dir, cli);
        failingThread(dir, cli);
        missingPlatform(dir, cli);
        if (process.platform === "linux" && process.arch === "x64") {
            invalidImports(dir, cli);
        }
    },
);

function missingPlatform(dir, cli) {
    const client = join(dir, "node_modules/client");
    mkdirSync(join(client, "src"), { recursive: true });
    writeFileSync(join(client, "package.json"), JSON.stringify({ name: "client", version: "1.0.0" }));
    writeFileSync(join(client, "tsonic.json"), JSON.stringify({ name: "client:", targets: ["rust"] }));
    writeFileSync(join(client, "src/read.ts"), 'export { sample } from "platform:absent/sample";');
    const path = join(dir, "package.json");
    const pkg = json(path);
    pkg.dependencies.client = "1.0.0";
    writeFileSync(path, JSON.stringify(pkg));
    writeFileSync(
        join(dir, "src/main.ts"),
        'import { sample } from "client:read"; export function main(): void { sample(); }',
    );
    assert.throws(
        () => run(dir, process.execPath, join(cli, "out/js/start.mjs"), "build"),
        error => {
            const message = String(error.stdout) + String(error.stderr);
            assert.match(message, /No Rust file for module platform:absent\/sample/);
            assert.doesNotMatch(message, /Cargo\.toml|cargo fetch/);
            return true;
        },
    );
}

function failingThread(dir, cli) {
    writeFileSync(
        join(dir, "src/main.ts"),
        `import { Builder } from "std::thread";
function checked(pid: int32): int32 {
    if (pid === 0) throw new Error("zero");
    return pid;
}
function launch(source: int32): void { const pid = source; new Builder().spawn(move((): int32 => checked(pid))); }
export function main(): void { launch(7); }
`,
    );
    assert.throws(
        () => run(dir, process.execPath, join(cli, "out/js/start.mjs"), "build"),
        error => {
            assert.match(String(error.stdout) + String(error.stderr), /RUST_LINK .*nonfailing closure/);
            return true;
        },
    );
}

function application(dir, cli) {
    writeFileSync(
        join(dir, "src/main.ts"),
        `import { idle as elapsed } from "platform:loop";
export async function main(): Task<void> { elapsed(); }
`,
    );
    writeFileSync(join(dir, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["rust"] }));
    const cargo = join(dir, "Cargo.toml");
    writeFileSync(
        cargo,
        readFileSync(cargo, "utf8").replace(
            '[lib]\npath="out/rust/lib.rs"',
            '[[bin]]\nname="probe"\npath="out/rust/main.rs"',
        ),
    );
    run(dir, process.execPath, compiler, "build");
    const emitted = readFileSync(join(dir, "out/rust/main.rs"), "utf8");
    assert.match(emitted, /#\[forbid\(unsafe_code\)\]\s+mod tsonic_driver \{/);
    assert.match(emitted, /impl Wake for Right/);
    assert.match(emitted, /close_frame\(Pin::as_mut\(&mut future\), release\)/);
    assert.match(emitted, /tsonic_driver::application\(/);
    assert.doesNotMatch(emitted, /tsonic_runtime::start::run|wait::idle_time/);
}

const workerSource = `function job(input: owned<uint32>): uint32 {
    if (input === 0) throw new Error("worker failure");
    return input + 1;
}
function dedicated(): void {
    const value: int32 = 41;
    const thread = spawn<int32>(() => value + 1);
    if (move(thread).join() !== 42) throw new Error("wrong result");
    const completed = spawn<void>(() => {});
    move(completed).join();
    { const detached = spawn<uint32>(() => job(5)); }
    const failed = spawn<uint32>(() => job(0));
    try {
        move(failed).join();
    } catch (error) {
        if (error.message !== "worker failure") throw move(error);
        return;
    }
    throw new Error("lost thread error");
}
async function workers(): Task<void> {
    dedicated();
    const input: uint32 = 41;
    const answer = await pooled<uint32>(() => job(input));
    if (answer !== 42) throw new Error("wrong worker result");
    { const closed = pooled<uint32>(() => job(5)); }
    try {
        await pooled<uint32>(() => job(0));
    } catch (error) {
        if (error.message !== "worker failure") throw move(error);
        return;
    }
    throw new Error("lost worker error");
}
`;

function suspensionSource(dir) {
    writeFileSync(
        join(dir, "src/main.ts"),
        `import { suspend, background } from "common:tasks";
import { Wake } from "common:tasks/completion";
import { pooled, spawn } from "common:threads";
type Resume = (error: owned<Error | null>) => void;
function register(resume: owned<Resume>): void { resume(null); }
function detach(): void {}
function live(): boolean { return true; }
async function registerFirst(wake: Wake, started: Atomic<boolean>): Task<void> {
    started.store(true);
    const owner = copy(wake);
    await owner.wait();
}
async function retained(input: Shared<Atomic<uint32>>, gate: Wake): Task<uint32> {
    const saved = copy(input);
    await gate.wait();
    return saved.value.load();
}
function launch(gate: Wake): Task<uint32> {
    const local = new Shared<Atomic<uint32>>(new Atomic<uint32>(42));
    return retained(local, gate);
}
${workerSource}async function ready(): Task<void> {}
async function observe(): Task<void> {
    await suspend(register, detach);
    await suspend(register, detach, live);
    const wake = new Wake();
    wake.wake();
    await wake.wait();
    const started = new Atomic<boolean>(false);
    const pending = registerFirst(wake, started);
    if (!started.load()) throw new Error("late task prefix");
    wake.wake();
    await move(pending);
    const work = launch(wake);
    wake.wake();
    const answer = await move(work);
    if (answer !== 42) throw new Error("lost shared handle");
    { const closed = launch(wake); }
    { const unused = ready(); }
    await workers();
}
export function main(): void { background(observe()); }
`,
    );
}

function workerCall(dir, root) {
    const receive = root.match(/fn receive<[^]*?Ok\(Poll::Pending\)/)?.[0];
    assert.ok(receive);
    const current = receive.match(/let ticket = (crate::\w+::\w+)\(\)\??;/);
    const worker = receive.match(
        /cell\.wake = Some\(cx\.waker\(\)\.clone\(\)\);\s*\}\s*(crate::(\w+)::(\w+))\(\)(\??);\s*Ok\(Poll::Pending\)/,
    );
    assert.ok(current && worker && current.index < worker.index);
    assert.notEqual(current[1], worker[1]);
    const paths = [...root.matchAll(/#\[path = "([^"]+)"\] mod (\w+);/g)];
    const path = paths.find(entry => entry[2] === worker[2]);
    assert.ok(path);
    const body = readFileSync(join(dir, "out/rust", path[1]), "utf8");
    const result = worker[4] ? "Result<(), tsonic_runtime::Failure>" : "()";
    assert.ok(body.includes(`fn ${worker[3]}() -> ${result} {`));
}

function suspension(dir, cli) {
    suspensionSource(dir);
    run(dir, process.execPath, compiler, "build");
    const root = readFileSync(join(dir, "out/rust/main.rs"), "utf8");
    const types = readFileSync(join(dir, "out/rust/tsonic_types.rs"), "utf8");
    assert.match(types, /fn end\(self: Box<Self>\)[^\n]+self\.0\.try_release\(\)/);
    assert.match(types, /Self::Bound\(f\) = self \{ return f\.end\(\)/);
    const firstPoll = root.indexOf("Pin::as_mut(&mut future).poll(&mut Context::from_waker(Waker::noop()))");
    assert.ok(firstPoll >= 0 && firstPoll < root.indexOf("let ticket = enter(future,"));
    assert.match(root, /reply\.publish\(answer\)\?;\s*return Ok\(Task \{ reply, ticket: None \}\)/);
    assert.match(root, /tsonic_runtime::wait::submit\(Box::new/);
    workerCall(dir, root);
    assert.match(root, /fn suspend\(register: [^\n]+referenced: Option</);
    assert.match(root, /let ticket = crate::\w+::current\(\)/);
    assert.match(root, /let id = crate::\w+::subscribe\(register, detach, referenced, deliver\)/);
    assert.match(root, /fn cancel\(ticket: u64\)[^\n]+crate::\w+::cancel\(ticket\)/);
    assert.match(root, /target\.publish\(match error/);
    assert.match(root, /tsonic_driver::suspend\([^,]+, [^,]+, None\)\?/);
    assert.match(root, /tsonic_driver::suspend\([^,]+, [^,]+, Some\(/);
    assert.match(root, /tsonic_driver::background\(/);
    assert.doesNotMatch(root, /tsonic_runtime::task::begin/);
    cpSync(join(dir, "out/rust/fault.rs"), join(dir, "node_modules/@tsonic/rust/runtime/fault.rs"));
    run(dir, "cargo", "run", "--offline", "--locked", "--quiet");
    run(dir, "cargo", "run", "--offline", "--locked", "--release", "--quiet");
}
