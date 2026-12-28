import { startsWith } from "common:text";
import { spawnSync, SpawnSyncOptions } from "node:child_process";
import { environment, stdout } from "node:process";

function expectBytes(actual: Slice<uint8>, expected: Slice<uint8>, label: string): void {
    if (actual.len() !== expected.len()) throw new Error(label + " count");
    for (let i: uint32 = 0; i < expected.len(); i += 1) {
        if (actual[i] !== expected[i]) throw new Error(label + " byte");
    }
}

export function main(): void {
    const helloBytes: uint8[] = [111, 117, 116, 58, 104, 101, 108, 108, 111];
    let options = new SpawnSyncOptions();
    const inputBytes: uint8[] = [65, 66];
    options.input = move(inputBytes);
    options.killSignal = "sigpipe";
    options.stderr = "ignore";

    options.shell = "";
    const args = ["ignored", "./echo.mjs", "hello", "end"];
    const echoed = spawnSync((environment().get("TSONIC_TEST_NODE") ?? ""), ["-e", "process.stdin.pipe(process.stdout)"], options);
    if ((echoed.status ?? -1) !== 0) throw new Error("echo status");
    const expected: uint8[] = [65, 66];
    expectBytes(echoed.stdout, expected, "stdin");
    const result = spawnSync((environment().get("TSONIC_TEST_NODE") ?? ""), args.slice(1, 3), options);
    const status = result.status;
    if ((status ?? -1) !== 0) throw new Error("status");
    expectBytes(result.stdout, helloBytes, "stdout");
    if (result.stderr.len() !== 0) throw new Error("stderr count");

    let invalidOptions = new SpawnSyncOptions();
    invalidOptions.stdin = "unsupported";
    let threwInvalid: boolean = false;
    try {
        spawnSync((environment().get("TSONIC_TEST_NODE") ?? ""), ["./echo.mjs", "hello"], invalidOptions);
    } catch (error) {
        threwInvalid = true;
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
    }
    if (!threwInvalid) throw new Error("invalid not thrown");

    options.killSignal = "missing-signal";
    try {
        spawnSync((environment().get("TSONIC_TEST_NODE") ?? ""), ["--version"], options);
        throw new Error("unknown child signal");
    } catch (error) {
        if (!error.message.startsWith("ERR_UNKNOWN_SIGNAL:")) throw move(error);
    }
    const bad = spawnSync("bad\x00file");
    if ((bad.errorCode ?? "") !== "ERR_INVALID_ARG_VALUE" || bad.status !== null) {
        throw new Error("invalid executable");
    }
    let limit = new SpawnSyncOptions();
    limit.timeout = 200;
    const stopped = spawnSync((environment().get("TSONIC_TEST_NODE") ?? ""), ["-e", "setTimeout(() => {}, 30000)"], limit);
    if ((stopped.signal ?? "") !== "SIGTERM" || stopped.errorCode !== null || stopped.status !== null) {
        throw new Error("timeout signal");
    }

    stdout().write("sync-options ok\n");
}
