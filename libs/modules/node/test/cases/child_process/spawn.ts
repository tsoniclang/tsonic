import { startsWith } from "common:text";
import { spawn, execFile, ExecFileOptions } from "node:child_process";
import { environment, stdout } from "node:process";
import { bytes as readBytes } from "node:stream/consumers";

function expectBytes(actual: Slice<uint8>, expected: Slice<uint8>, label: string): void {
    if (actual.len() !== expected.len()) throw new Error(label + " count");
    for (let i: uint32 = 0; i < expected.len(); i += 1) {
        if (actual[i] !== expected[i]) throw new Error(label + " byte");
    }
}

async function invalidLaunchAndTimeout(): Task<void> {
    try {
        spawn("bad\x00file");
        throw new Error("spawn accepted NUL");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
    }
    const invalid = execFile("bad\x00file");
    try {
        await move(invalid);
        throw new Error("execFile accepted NUL");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
    }
    let options = new ExecFileOptions();
    options.timeout = 200;
    const stopped = await execFile((environment().get("TSONIC_TEST_NODE") ?? ""), ["-e", "setTimeout(() => {}, 30000)"], options);
    if (stopped.exitCode !== null || (stopped.signal ?? "") !== "SIGTERM") throw new Error("timeout signal");
}

export async function main(): Task<void> {
    await invalidLaunchAndTimeout();
    const helloBytes: uint8[] = [111, 117, 116, 58, 104, 101, 108, 108, 111];
    const badBytes: uint8[] = [111, 117, 116, 58, 98, 97, 100];
    const errBytes: uint8[] = [101, 114, 114];
    {
        const child = spawn((environment().get("TSONIC_TEST_NODE") ?? ""), ["./echo.mjs", "hello"]);
        const pid = child.pid;
        if (pid === null || pid <= 0) throw new Error("ok pid");
        const input = child.stdin.clone();
        const output = child.stdout.clone();
        const errors = child.stderr.clone();
        if (input === null || output === null || errors === null) throw new Error("ok pipes");
        input.close();
        const bytes = readBytes(output.clone());
        const errorBytes = readBytes(errors.clone());
        const data = await move(bytes);
        const errorData = await move(errorBytes);
        output.close();
        errors.close();
        expectBytes(data, helloBytes, "ok stdout");
        expectBytes(errorData, errBytes, "ok stderr");
        const first = await child.wait();
        if ((first.exitCode ?? -1) !== 0 || first.signal !== null) throw new Error("ok wait");
        const second = await child.wait();
        if ((second.exitCode ?? -1) !== 0 || second.signal !== null) throw new Error("ok repeat wait");
        if ((child.exitCode() ?? -1) !== 0 || child.signalCode() !== null || child.killed()) throw new Error("ok state");
        stdout().write("spawn ok\n");
    }
    {
        const child = spawn((environment().get("TSONIC_TEST_NODE") ?? ""), ["./echo.mjs", "bad"]);
        const pid = child.pid;
        if (pid === null || pid <= 0) throw new Error("bad pid");
        const input = child.stdin.clone();
        const output = child.stdout.clone();
        const errors = child.stderr.clone();
        if (input === null || output === null || errors === null) throw new Error("bad pipes");
        input.close();
        const bytes = readBytes(output.clone());
        const errorBytes = readBytes(errors.clone());
        const data = await move(bytes);
        const errorData = await move(errorBytes);
        output.close();
        errors.close();
        expectBytes(data, badBytes, "bad stdout");
        expectBytes(errorData, errBytes, "bad stderr");
        const first = await child.wait();
        if ((first.exitCode ?? -1) !== 7 || first.signal !== null) throw new Error("bad wait");
        const second = await child.wait();
        if ((second.exitCode ?? -1) !== 7 || second.signal !== null) throw new Error("bad repeat wait");
        if ((child.exitCode() ?? -1) !== 7 || child.signalCode() !== null || child.killed()) throw new Error("bad state");
        stdout().write("spawn bad\n");
    }
    await stop();
}

async function stop(): Task<void> {
    const child = spawn((environment().get("TSONIC_TEST_NODE") ?? ""), ["-e", "setInterval(() => {}, 1000)"]);
    if (child.exitCode() !== null) throw new Error("early exit code");
    if (!child.kill("sigterm") || !child.killed()) throw new Error("failed to stop child");
    const result = await child.wait();
    if ((result.signal ?? "") !== "SIGTERM" || result.exitCode !== null) throw new Error("child exit signal");
    if (child.kill("SIGTERM")) throw new Error("signalled exited child");
}
