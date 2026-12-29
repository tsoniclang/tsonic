import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { executable, supplyRuntime } from "./cli.mjs";
import { runtime } from "../support/build.mjs";

test("two packages select one native module with a locally used forwarded result", async () => {
    const dir = mkdtempSync(join(tmpdir(), "rust selected names "));
    const packages = join(dir, "node_modules");
    const peer = join(packages, "peer");
    const write = (name, content) => writeFileSync(join(dir, name), content);
    const run = (tool, ...args) => execFileSync(tool, args, { cwd: dir, encoding: "utf8", timeout: 180000 });
    mkdirSync(join(peer, "src"), { recursive: true });
    mkdirSync(join(dir, "src"));
    cpSync(runtime, join(packages, "@tsonic/rust/runtime"), { recursive: true });
    supplyRuntime(dir);
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    pkg.dependencies.peer = "1.0.0";
    write("package.json", JSON.stringify(pkg));
    write("node_modules/peer/package.json", JSON.stringify({ name: "peer", version: "1.0.0" }));
    write("node_modules/peer/tsonic.json", JSON.stringify({ name: "peer:", targets: ["rust"] }));
    write(
        "node_modules/peer/src/ip.ts",
        `import { Ipv6Addr, TcpListener } from "std::net";
export function receive(listener: TcpListener): void { listener.accept(); }
export function local(): string { return Ipv6Addr.from_str("::1").to_string(); }
`,
    );
    write("tsonic.json", JSON.stringify({ main: "src/main.ts", targets: ["rust"] }));
    write(
        "src/main.ts",
        `import { Ipv4Addr, SocketAddr } from "std::net";
import { local } from "peer:ip";
export function keep(address: SocketAddr): void {}
export function main(): void {
    const ip = Ipv4Addr.from_str("127.0.0.1");
    if (ip.to_string() !== "127.0.0.1" || local() !== "::1") throw new Error("address");
}
`,
    );
    write(
        "Cargo.toml",
        `[package]
name="address"
version="0.1.0"
edition="2024"
[[bin]]
name="address"
path="out/rust/main.rs"
[dependencies]
tsonic_runtime={path="node_modules/@tsonic/rust/runtime"}
platform_rust={path="node_modules/@tsonic/platform-rust"}
libc="0.2"
`,
    );
    run("cargo", "generate-lockfile", "--offline");
    run(process.execPath, await executable(), "build");
    const rust = readFileSync(join(dir, "out/rust/tsonic_types.rs"), "utf8");
    assert.match(rust, /std::net::Ipv4Addr/);
    assert.match(rust, /std::net::Ipv6Addr/);
    cpSync(join(dir, "out/rust/fault.rs"), join(packages, "@tsonic/rust/runtime/fault.rs"));
    assert.equal(run("cargo", "run", "--locked", "--quiet", "--offline"), "");
});
