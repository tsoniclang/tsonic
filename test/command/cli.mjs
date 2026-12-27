import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { commandPackage } from "../../scripts/command-package.mjs";

let staged;
export async function executable() {
    if (process.env.TSONIC_RUST_COMMAND) return process.env.TSONIC_RUST_COMMAND;
    if (staged) return staged;
    const command = mkdtempSync(join(tmpdir(), "rust command "));
    await commandPackage(command);
    const js = join(dirname(fileURLToPath(import.meta.resolve("@tsonic/javascript"))), "start.mjs");
    execFileSync(process.execPath, [js, "build"], { cwd: command });
    staged = join(command, "out/js/start.mjs");
    return staged;
}

// Invoke both implementations whenever the native command has been staged.
export async function commandsForInputs() {
    const commands = [[process.execPath, await executable()]];
    if (process.env.TSONIC_RUST_NATIVE) commands.push([process.env.TSONIC_RUST_NATIVE]);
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
