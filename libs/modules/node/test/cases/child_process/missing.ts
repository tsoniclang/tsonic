import { startsWith } from "common:text";
import { Atomic } from "common:atomic";
import { Map } from "common:collections";
import { Rc } from "common:rc";
import { execFile, execFileBytes, spawn, spawnSync, SpawnSyncOptions } from "node:child_process";
import { stdout } from "node:process";

function expectMissing(label: string, message: string): void {
    if (!message.startsWith("ENOENT:")) throw new Error(label + " code");
}

function workingDirectory(): void {
    let options = new SpawnSyncOptions();
    options.cwd = "./echo.mjs";
    for (const file of ["echo", "/bin/echo", "tsonic-missing-executable"]) {
        const failed = spawnSync(file, [], options);
        if (failed.pid !== null || (failed.errorCode ?? "") !== "ENOTDIR") throw new Error("cwd " + file);
    }
    let env = new Map<string, string>();
    env.set("PATH", "./echo.mjs:/bin");
    options.cwd = ".";
    options.env = move(env);
    const found = spawnSync("echo", [], options);
    if ((found.status ?? -1) !== 0 || found.errorCode !== null) throw new Error("skip PATH file");
}

export async function main(): Task<void> {
    workingDirectory();
    try {
        await execFile("./absent");
        throw new Error("execFile missing succeeded");
    } catch (error) {
        expectMissing("execFile", error.message);
        stdout().write("execFile missing\n");
    }
    try {
        await execFileBytes("./absent");
        throw new Error("execFileBytes missing succeeded");
    } catch (error) {
        expectMissing("execFileBytes", error.message);
        stdout().write("execFileBytes missing\n");
    }
    const sync = spawnSync("./absent");
    if (sync.pid !== null || sync.status !== null || sync.signal !== null) throw new Error("spawnSync missing status");
    if (sync.stdout.len() !== 0 || sync.stderr.len() !== 0) throw new Error("spawnSync missing bytes");
    if ((sync.errorCode ?? "") !== "ENOENT") throw new Error("spawnSync missing code");
    stdout().write("spawnSync missing\n");
    const child = spawn("./absent");
    const notified = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const mark = notified.clone();
    const token = child.onError(move((error: Error): void => {
        mark.value.store(error.message.startsWith("ENOENT:"));
    }));
    const input = child.stdin.clone();
    if (input !== null) input.close();
    const output = child.stdout.clone();
    if (output !== null) output.close();
    const errors = child.stderr.clone();
    if (errors !== null) errors.close();
    try {
        await child.wait();
        throw new Error("spawn missing succeeded");
    } catch (error) {
        expectMissing("spawn", error.message);
        stdout().write("spawn missing\n");
    }
    if (!notified.value.load()) throw new Error("missing child error event");
    token.close();
    try {
        await child.wait();
        throw new Error("spawn repeat missing succeeded");
    } catch (error) {
        expectMissing("spawn repeat", error.message);
        stdout().write("spawn repeat missing\n");
    }
}
