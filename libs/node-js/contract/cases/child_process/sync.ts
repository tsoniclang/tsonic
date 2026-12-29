import { spawnSync } from "node:child_process";
import { environment, stdout } from "node:process";

function expectBytes(actual: Slice<uint8>, expected: Slice<uint8>, label: string): void {
    if (actual.len() !== expected.len()) throw new Error(label + " count");
    for (let i: uint32 = 0; i < expected.len(); i += 1) {
        if (actual[i] !== expected[i]) throw new Error(label + " byte");
    }
}

export function main(): void {
    const helloBytes: uint8[] = [111, 117, 116, 58, 104, 101, 108, 108, 111];
    const badBytes: uint8[] = [111, 117, 116, 58, 98, 97, 100];
    const errBytes: uint8[] = [101, 114, 114];
    const ok = spawnSync((environment().get("TSONIC_TEST_NODE") ?? ""), ["./echo.mjs", "hello"]);
    const okPid = ok.pid;
    if (okPid === null || okPid <= 0) throw new Error("ok pid");
    if ((ok.status ?? -1) !== 0 || ok.signal !== null || ok.errorCode !== null) throw new Error("ok status");
    expectBytes(ok.stdout, helloBytes, "ok stdout");
    expectBytes(ok.stderr, errBytes, "ok stderr");
    stdout().write("sync ok\n");
    const bad = spawnSync((environment().get("TSONIC_TEST_NODE") ?? ""), ["./echo.mjs", "bad"]);
    const badPid = bad.pid;
    if (badPid === null || badPid <= 0) throw new Error("bad pid");
    if ((bad.status ?? -1) !== 7 || bad.signal !== null || bad.errorCode !== null) throw new Error("bad status");
    expectBytes(bad.stdout, badBytes, "bad stdout");
    expectBytes(bad.stderr, errBytes, "bad stderr");
    stdout().write("sync bad\n");
}
