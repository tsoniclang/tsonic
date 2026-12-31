import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { temporaryDirectory } from "../support/temporary.mjs";
import { executable, writeProgram } from "./cli.mjs";

const clients = new URL("../../../../libs/test/contracts/platform/rust/", import.meta.url);

for (const [file, behavior] of [
    ["channel", "receives a local packet without transferring descriptors"],
    ["child", "waits for a child with ignored streams and reaps its exit code"],
    ["local", "checks the host query and binds a numeric loopback address"],
    ["watch", "opens an idle file watch and reports a missing path"],
]) {
    test("the Rust bridge " + behavior, async () => {
        const cwd = temporaryDirectory("rust bridge ");
        writeProgram(cwd, readFileSync(new URL(file + ".ts", clients), "utf8"));
        const options = { cwd, encoding: "utf8", timeout: 180_000 };
        execFileSync(process.execPath, [await executable(), "build"], options);
        execFileSync("cargo", ["run", "--offline", "--quiet"], options);
    });
}
