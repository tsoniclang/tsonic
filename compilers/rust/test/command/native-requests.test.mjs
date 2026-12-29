import { fileURLToPath } from "node:url";
import { libraries } from "../programs/applications/packages.mjs";
import { temporaryDirectory } from "../support/temporary.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { executable, supplyRuntime } from "./cli.mjs";

test("two packages select one native module with a locally used forwarded result", async () => {
    const dir = temporaryDirectory("rust selected names ");
    const packages = join(dir, "node_modules");
    const peer = join(packages, "peer");
    const write = (name, content) => writeFileSync(join(dir, name), content);
    const run = (tool, ...args) => execFileSync(tool, args, { cwd: dir, encoding: "utf8", timeout: 180000 });
    mkdirSync(join(peer, "src"), { recursive: true });
    mkdirSync(join(dir, "src"));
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
    assert.equal(run("cargo", "run", "--locked", "--quiet", "--offline"), "");
});

test("the public runtime forward binds the platform handle and its selected Clone method", async () => {
    const dir = temporaryDirectory("rust forwarded owner ");
    const write = (name, text) => writeFileSync(join(dir, name), text);
    const run = (tool, ...args) => execFileSync(tool, args, { cwd: dir, timeout: 180000, encoding: "utf8" });
    mkdirSync(join(dir, "src"));
    supplyRuntime(dir);
    write("tsonic.json", JSON.stringify({ targets: { rust: { exports: { "src/main.ts": ["duplicate"] } } } }));
    write(
        "src/main.ts",
        `import { Handle } from "platform:interop";
export function duplicate(value: Handle): Handle { return value.clone(); }
`,
    );
    write(
        "Cargo.toml",
        `[package]
name="forwarded"
version="0.1.0"
edition="2024"
[lib]
path="out/rust/lib.rs"
[dependencies]
tsonic_runtime={path="node_modules/@tsonic/rust/runtime"}
platform_rust={path="node_modules/@tsonic/platform-rust"}
libc="0.2"
`,
    );
    run("cargo", "generate-lockfile", "--offline");
    run(process.execPath, await executable(), "build");
    const root = readFileSync(join(dir, "out/rust/lib.rs"), "utf8");
    assert.match(root, / as core::clone::Clone>::clone\(/);
    run("cargo", "check", "--lib", "--locked", "--offline", "-j2");
});

// Exercise the installed entry points with the normal command and Cargo graph.
for (const [name, clients] of [
    ["memory", ["cases/fill", "native/layout"]],
    ["pointers", ["cases/raw", "cases/owned", "native/layout"]],
]) {
    test("installed " + name + " clients preserve the storage contract", async () => {
        const dir = temporaryDirectory("rust " + name + " ");
        const root = fileURLToPath(new URL("packages/" + name + "/", libraries));
        const run = (tool, ...args) => execFileSync(tool, args, { cwd: dir, encoding: "utf8", timeout: 180000 });
        const write = (file, text) => writeFileSync(join(dir, file), text);
        const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
        supplyRuntime(dir);
        const target = join(dir, "node_modules", pkg.name);
        mkdirSync(target, { recursive: true });
        for (const part of ["package.json", ...pkg.files]) {
            cpSync(join(root, part), join(target, part), { recursive: true });
        }
        const app = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
        app.dependencies[pkg.name] = pkg.version;
        write("package.json", JSON.stringify(app));
        mkdirSync(join(dir, "src"));
        write("tsonic.json", JSON.stringify({ main: "src/main.ts", targets: ["rust"] }));
        write(
            "Cargo.toml",
            `[package]
name="storage_client"
version="0.1.0"
edition="2024"
[[bin]]
name="storage_client"
path="out/rust/main.rs"
[dependencies]
tsonic_runtime={path="node_modules/@tsonic/rust/runtime"}
platform_rust={path="node_modules/@tsonic/platform-rust"}
libc="0.2"
`,
        );
        run("cargo", "generate-lockfile", "--offline");
        const cli = await executable();
        for (const client of clients) {
            write("src/main.ts", readFileSync(join(root, "test", client + ".ts")));
            run(process.execPath, cli, "build");
            assert.equal(run("cargo", "run", "--offline", "--locked", "--quiet", "-j2"), "", client);
        }
    });
}
