import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCommand } from "../../build/bootstrap.mjs";

let staged;
export async function executable() {
    if (process.env.TSONIC_RUST_COMMAND) {
        return process.env.TSONIC_RUST_COMMAND;
    }
    if (staged) {
        return staged;
    }
    const command = mkdtempSync(join(tmpdir(), "rust command "));
    staged = await buildCommand(command);
    return staged;
}

// Invoke both implementations whenever the native command has been staged.
export async function commandsForInputs() {
    const commands = [[process.execPath, await executable()]];
    if (process.env.TSONIC_RUST_NATIVE) {
        commands.push([process.env.TSONIC_RUST_NATIVE]);
    }
    return commands;
}

export function commandResult(command, cwd, action, status, env = process.env) {
    const [bin, ...args] = command;
    const run = spawnSync(bin, args.concat(action), { cwd, env, encoding: "utf8" });
    assert.ifError(run.error);
    assert.equal(run.signal, null, run.stderr);
    const report = run.stdout + run.stderr;
    assert.equal(run.status, status, report);
    return report;
}

export function supplyRuntime(dir) {
    const libs = process.env.TSONIC_LIBS ?? fileURLToPath(new URL("../../../../libs", import.meta.url));
    const packages = join(dir, "node_modules/@tsonic");
    cpSync(join(libs, "common"), join(packages, "common"), { recursive: true });
    cpSync(join(libs, "platform/rust"), join(packages, "platform-rust"), { recursive: true });
    writeFileSync(
        join(dir, "package.json"),
        JSON.stringify({
            name: "probe",
            dependencies: {
                "@tsonic/common": "0.3.0",
                "@tsonic/rust": "0.3.0",
                "@tsonic/platform-rust": "0.3.0",
            },
        }),
    );
    const wrapper = {
        name: "@tsonic/rust",
        version: "0.3.0",
        tsonic: {
            target: "rust",
            runtime: {
                package: "@tsonic/common",
                platform: "@tsonic/platform-rust",
                failure: { module: "common:failure", factory: "makeReport" },
                broker: {
                    module: "common:executor/broker",
                    readyWhile: "readyWhile",
                    handle: "handle",
                    wake: "wake",
                    wait: "wait",
                    cancel: "cancel",
                    shutdown: "shutdown",
                    idle: "idle",
                },
                executor: {
                    module: "common:executor/loop",
                    enter: "enter",
                    stop: "stop",
                    port: "port",
                    post: "post",
                    run: "run",
                    current: "current",
                    subscribe: "subscribe",
                    cancel: "cancel",
                    microtask: "microtask",
                    uncaught: "uncaught",
                    worker: "worker",
                },
            },
        },
        dependencies: { "@tsonic/common": "0.3.0" },
    };
    writeFileSync(join(dir, "node_modules/@tsonic/rust/package.json"), JSON.stringify(wrapper));
}
