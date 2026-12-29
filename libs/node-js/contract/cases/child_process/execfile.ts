import { execFile, execFileBytes } from "node:child_process";
import { environment, stdout } from "node:process";

function expectBytes(actual: Slice<uint8>, expected: Slice<uint8>, label: string): void {
    if (actual.len() !== expected.len()) throw new Error(label + " count");
    for (let i: uint32 = 0; i < expected.len(); i += 1) {
        if (actual[i] !== expected[i]) throw new Error(label + " byte");
    }
}

export async function main(): Task<void> {
    const helloBytes: uint8[] = [111, 117, 116, 58, 104, 101, 108, 108, 111];
    const badBytes: uint8[] = [111, 117, 116, 58, 98, 97, 100];
    const errBytes: uint8[] = [101, 114, 114];
    const ok = await execFile((environment().get("TSONIC_TEST_NODE") ?? ""), ["./echo.mjs", "hello"]);
    if (ok.stdout !== "out:hello" || ok.stderr !== "err") throw new Error("ok output");
    if ((ok.exitCode ?? -1) !== 0 || ok.signal !== null) throw new Error("ok status");
    stdout().write(ok.stdout + "/" + ok.stderr + "\n");
    const bad = await execFile((environment().get("TSONIC_TEST_NODE") ?? ""), ["./echo.mjs", "bad"]);
    if (bad.stdout !== "out:bad" || bad.stderr !== "err") throw new Error("bad output");
    if ((bad.exitCode ?? -1) !== 7 || bad.signal !== null) throw new Error("bad status");
    stdout().write(bad.stdout + "/" + bad.stderr + "\n");
    const okBytes = await execFileBytes((environment().get("TSONIC_TEST_NODE") ?? ""), ["./echo.mjs", "hello"]);
    if ((okBytes.exitCode ?? -1) !== 0 || okBytes.signal !== null) throw new Error("bytes ok status");
    expectBytes(okBytes.stdout, helloBytes, "bytes ok stdout");
    expectBytes(okBytes.stderr, errBytes, "bytes ok stderr");
    stdout().write("bytes ok\n");
    const badBytesResult = await execFileBytes((environment().get("TSONIC_TEST_NODE") ?? ""), ["./echo.mjs", "bad"]);
    if ((badBytesResult.exitCode ?? -1) !== 7 || badBytesResult.signal !== null) throw new Error("bytes bad status");
    expectBytes(badBytesResult.stdout, badBytes, "bytes bad stdout");
    expectBytes(badBytesResult.stderr, errBytes, "bytes bad stderr");
    stdout().write("bytes bad\n");
}
