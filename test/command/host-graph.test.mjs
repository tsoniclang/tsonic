import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { commandPackage } from "../../scripts/command-package.mjs";
import { executable } from "./cli.mjs";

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
    cpSync(join(libs, "common"), join(packages, "common"), { recursive: true });
    cpSync(join(libs, "platform-rust"), join(packages, "platform-rust"), { recursive: true });
    write("package.json", JSON.stringify({ name: "probe", dependencies: {
        "@tsonic/rust": "0.3.0", "@tsonic/platform-rust": "0.3.0"
    } }));
    supplyRuntime(dir, false);
    sourceFiles(write);
    run(dir, "cargo", "generate-lockfile", "--offline");
}

function supplyRuntime(dir, program) {
    const wrapper = {
        name: "@tsonic/rust", version: "0.3.0",
        tsonic: { target: "rust", runtime: {
            package: "@tsonic/common", platform: "@tsonic/platform-rust",
            failure: { module: "common:failure", factory: "makeReport" },
            broker: {
                module: "common:executor/broker", readyWhile: "readyWhile", handle: "handle",
                wake: "wake", wait: "wait", cancel: "cancel", shutdown: "shutdown"
            },
            executor: {
                module: "common:executor/loop", enter: "enter", stop: "stop", port: "port", post: "post", run: "run"
            }
        } },
        dependencies: { "@tsonic/common": "0.3.0" }
    };
    if (!program) {
        delete wrapper.tsonic.runtime.broker;
        delete wrapper.tsonic.runtime.executor;
    }
    writeFileSync(join(dir, "node_modules/@tsonic/rust/package.json"), JSON.stringify(wrapper));
}

function sourceFiles(write) {
    const exports = { "src/main.ts": ["pair", "guard", "architecture", "stamp"] };
    if (process.platform === "linux" && process.arch === "x64") {
        exports["src/priority.ts"] = ["priority"];
        write("src/priority.ts", `import { SYS_getpriority, syscall } from "libc";
export function priority(pid: int32): int64 {
    return unsafe(() => syscall(SYS_getpriority, 0, pid));
}
`);
    }
    write("tsonic.json", JSON.stringify({ targets: { rust: { exports } } }));
    write("Cargo.toml", `[package]
name="probe"
version="0.3.0"
edition="2024"
[lib]
path="out/rust/lib.rs"
[dependencies]
tsonic_runtime={path="node_modules/@tsonic/rust/runtime"}
libc="0.2"
platform_rust={path="node_modules/@tsonic/platform-rust"}
`);
    write("src/main.ts", `import { getuid } from "libc";
import { id } from "std::process";
import { ARCH } from "std::env::consts";
export function architecture(): string { return ARCH(); }
export class Stamp implements ImplicitlyCopyable {
    readonly id: uint32;
    constructor(id: uint32) { this.id = id; }
}
export function stamp(): Stamp { return new Stamp(7); }
export type Pair = { owner: uint32, pid: uint32 };
export function pair(): Pair { return { owner: unsafe(() => getuid()), pid: id() }; }
export function guard(n: uint32): uint32 { if (n === 0) throw new Error("zero"); return n; }
`);
}

test("the reader sees native signatures and shared type ids in the emitting compiler", {
    skip: libs ? false : "Set TSONIC_LIBS to the matching library source for the service integration test"
}, async () => {
    const dir = mkdtempSync(join(tmpdir(), "rust command service "));
    const cli = join(dir, "compiler");
    await commandPackage(cli, join(libs, "host/src/index.ts"));
    const js = join(dirname(fileURLToPath(import.meta.resolve("@tsonic/javascript"))), "start.mjs");
    run(cli, process.execPath, js, "build");
    supplier(dir);
    const path = join(dir, "out/rust/host-graph.json");
    run(dir, process.execPath, await executable(), "build");
    assert.equal(existsSync(path), false);
    run(dir, process.execPath, join(cli, "out/js/start.mjs"), "build");
    const { operations, shapes, aliases, failurePlan } = json(path);
    if (process.platform === "linux" && process.arch === "x64") {
        assert.equal(operations.find(row => row.name === "priority").inputs.length, 1);
        assert.match(readFileSync(join(dir, "out/rust/lib.rs"), "utf8"), /libc::syscall\([^,]+, [^,]+, [^,)]+\)/);
    }
    const emitted = readFileSync(join(dir, "out/rust/lib.rs"), "utf8");
    assert.match(emitted, /Text::from\([^;]*std::env::consts::ARCH\b/);
    assert.doesNotMatch(emitted, /std::env::consts::ARCH\(/);
    assert.doesNotMatch(emitted, /mod tsonic_driver/);
    assert.ok(!operations.some(row => ["enter", "stop", "port", "post", "run"].includes(row.name)));
    const pair = operations.find(row => row.name === "pair");
    const guard = operations.find(row => row.name === "guard");
    assert.equal(guard.fails, true);
    assert.equal(guard.inputs[0].type, guard.result.type);
    const record = shapes.find(shape => shape.id === pair.result.type);
    assert.deepEqual(record.parts.map(part => part.name), ["owner", "pid"]);
    assert.ok(record.parts.every(part => part.type === guard.result.type));
    assert.equal(aliases.find(alias => alias.name === "Pair").type, record.id);
    assert.equal(new Set(shapes.map(shape => shape.id)).size, shapes.length);
    assert.ok(Number.isInteger(failurePlan.factory));
    const byId = id => shapes.find(shape => shape.id === id);
    assert.equal(byId(guard.result.type).implicit, false);
    assert.equal(byId(operations.find(row => row.name === "stamp").result.type).implicit, true);
    assert.equal(byId(failurePlan.report).parts[3].type, failurePlan.detail);
    const detail = byId(failurePlan.detail).parts.map(p => byId(p.type)).find(item => item.parts.length === 2);
    assert.deepEqual(failurePlan.kinds.map(k => k.id), byId(detail.parts[0].type).parts.map(p => p.type));
    assert.ok(failurePlan.kinds.every(k => k.name === byId(k.id).label));
    assert.deepEqual(detail.parts.map(part => part.name), ["kind", "nativeCode"]);
    for (const item of shapes) {
        for (const part of item.parts) assert.ok(shapes.some(shape => shape.id === part.type));
    }
    application(dir, cli);
});

function application(dir, cli) {
    supplyRuntime(dir, true);
    writeFileSync(join(dir, "src/main.ts"), "export async function main(): Task<void> {}\n");
    writeFileSync(join(dir, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["rust"] }));
    const cargo = join(dir, "Cargo.toml");
    writeFileSync(cargo, readFileSync(cargo, "utf8").replace('[lib]\npath="out/rust/lib.rs"', '[[bin]]\nname="probe"\npath="out/rust/main.rs"'));
    run(dir, process.execPath, join(cli, "out/js/start.mjs"), "build");
    const emitted = readFileSync(join(dir, "out/rust/main.rs"), "utf8");
    assert.match(emitted, /#\[forbid\(unsafe_code\)\]\s+mod tsonic_driver \{/);
    assert.match(emitted, /impl Wake for Right/);
    assert.match(emitted, /close_frame\(Pin::as_mut\(&mut future\), release\)/);
    assert.match(emitted, /tsonic_driver::application\(/);
    assert.doesNotMatch(emitted, /tsonic_runtime::start::run/);
}
