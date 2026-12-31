import { Map } from "common:collections";
import { execFileSync, execFileSyncBytes, ExecFileSyncOptions, spawn, SpawnOptions } from "node:child_process";
import { environment, stdout } from "node:process";

export async function main(): Task<void> {
    let options = new ExecFileSyncOptions();
    let childEnvironment = new Map<string, string>();
    childEnvironment.set("TSONIC_CHILD_TEST", "named");
    options.env = move(childEnvironment);
    const child = execFileSync(environment().get("TSONIC_TEST_NODE") ?? "", ["./echo.mjs", "env"], options);
    if (child.stdout !== "named" || child.stderr !== "err" || (child.exitCode ?? -1) !== 0) throw new Error("named");
    options.env = new Map<string, string>();
    if (execFileSync(environment().get("TSONIC_TEST_NODE") ?? "", ["./echo.mjs", "env"], options).stdout !== "empty")
        throw new Error("empty");
    const bad = execFileSyncBytes(environment().get("TSONIC_TEST_NODE") ?? "", ["./echo.mjs", "bad"]);
    if (bad.stdout.len() !== 7 || bad.stdout[6] !== 100 || (bad.exitCode ?? -1) !== 7) throw new Error("exit");
    let quiet = new SpawnOptions();
    quiet.stdin = "ignore";
    quiet.stdout = "ignore";
    quiet.stderr = "ignore";
    const running = spawn(environment().get("TSONIC_TEST_NODE") ?? "", ["./echo.mjs", "hello"], quiet);
    if (running.stdin !== null || running.stdout !== null || running.stderr !== null) throw new Error("ignore");
    const remove = running.onExit((code: int32 | null, signal: string | null): void => {
        throw new Error("called removed exit subscription");
    });
    remove.close();
    const subscription = running.onExit((code: int32 | null, signal: string | null): void => {
        if ((code ?? -1) !== 0 || signal !== null) throw new Error("exit status");
        stdout().write("exit\n");
    });
    const a = running.wait();
    const b = running.wait();
    const first = await move(a);
    const second = await move(b);
    if ((first.exitCode ?? -1) !== 0 || (second.exitCode ?? -1) !== 0) throw new Error("parallel waits");
    subscription.close();
    stdout().write("options\n");
}
