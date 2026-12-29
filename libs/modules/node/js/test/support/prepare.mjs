import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "../../../../..");

export function library(group, target) {
    if (["json", "memory", "pointers"].includes(group)) {
        return join(root, "packages", group);
    }
    return join(root, "modules", group === "web" ? "js" : "node", target === "js" ? "js" : "native");
}

function fixture(folder) {
    mkdirSync(join(folder, "src"), { recursive: true });
    writeFileSync(join(folder, "data"), Buffer.alloc(1024 * 1024, 65));
    writeFileSync(join(folder, "unicode"), "café 東京 ☀️\n".repeat(1024));
    writeFileSync(join(folder, "list.json"), JSON.stringify(Array(128).fill({ id: 1234, name: "sapphires" })));
    for (let i = 0; i < 8; i++) {
        const dir = join(folder, "tree", "dir" + i);
        mkdirSync(dir, { recursive: true });
        for (let j = 0; j < 32; j++) {
            writeFileSync(join(dir, "f" + j), "");
        }
    }
}

const client = `import { stdin, env } from "node:process";
import { bench } from "./subject";
export async function main(): Task<void> {
    const source = stdin();
    const name = env("CASE") ?? "";
    while (true) {
        const next = await source.read();
        if (next === null) break;
        await bench(name);
    }
}`;

function javascript(folder, packages) {
    const dependencies = {};
    mkdirSync(join(folder, "node_modules/@tsonic"), { recursive: true });
    for (const dir of packages) {
        const { name, version } = JSON.parse(readFileSync(join(dir, "package.json")));
        symlinkSync(dir, join(folder, "node_modules", name), "dir");
        dependencies[name] = version;
    }
    writeFileSync(join(folder, "package.json"), JSON.stringify({ private: true, type: "module", dependencies }));
    execFileSync(process.execPath, [process.env.TSONIC_JS, "build"], { cwd: folder, stdio: "inherit" });
}

const runner = `
from std.sys import argv
from std.ffi import external_call as call_os

def main() raises:
    var case_name = String(argv()[1])
    var signal: UInt8 = 0
    while call_os["read", Int](Int32(0), Pointer(to=signal), Int(1)) == 1:
        var result = bench(case_name)
        print(result[0], result[1])
        _ = call_os["fflush", Int32](Int(0))
`;

const links = {
    memory: [],
    pointers: [],
    node: [
        ["crypto", 3],
        ["z", 1],
        ["curl", 4],
    ],
    web: [["icui18n", 78]],
    json: [["json-c", 5]],
    http: [
        ["event_extra-2.1", 7],
        ["event_core-2.1", 7],
    ],
};

function nativeLinks(group) {
    if (!links[group].length) {
        return [];
    }
    const mac = process.platform === "darwin";
    if (mac) {
        assert.ok(process.env.CONDA_PREFIX, "Run the Mojo controls in the Pixi environment");
    }
    const folder = mac ? join(process.env.CONDA_PREFIX, "lib") : "/usr/lib/x86_64-linux-gnu";
    const libraries = links[group].map(([name, major]) =>
        join(folder, mac ? `lib${name}.${major}.dylib` : `lib${name}.so.${major}`),
    );
    if (mac) {
        libraries.unshift("-rpath", folder);
    }
    return libraries.flatMap(value => ["-Xlinker", value]);
}

function handwritten(folder, group) {
    const source = join(library(group, "mojo"), "test/cost");
    const text = readFileSync(join(source, group + ".mojo"), "utf8");
    writeFileSync(join(folder, "hand.mojo"), text + (group === "http" ? "" : runner));
    const libraries = nativeLinks(group);
    execFileSync(process.env.TSONIC_MOJO, ["build", "-O3", "-I", source, ...libraries, "hand.mojo", "-o", "hand"], {
        cwd: folder,
        stdio: "inherit",
    });
}

async function native(folder, packages) {
    const support = dirname(process.env.TSONIC_DRIVER);
    const { environment } = await import(pathToFileURL(join(support, "environment.mjs")));
    environment(
        folder,
        packages.map(tsonic => ({ tsonic, fixture: true })),
    );
    const options = { cwd: folder, stdio: "inherit" };
    execFileSync(process.execPath, [process.env.TSONIC_MOJO_COMMAND, "build"], options);
    execFileSync(
        process.env.TSONIC_MOJO,
        ["build", "-O3", "-I", "out/mojo", "out/mojo/start.mojo", "-o", "app"],
        options,
    );
}

export async function prepare(folder, group, target) {
    assert.ok(["js", "mojo"].includes(target));
    fixture(folder);
    const names = [...new Set([library("node", target), library(group, target)])];
    const ts = join(library(group, "js"), "test/cost", group + ".ts");
    if (group !== "http") {
        writeFileSync(join(folder, "src/main.ts"), client);
    }
    copyFileSync(ts, join(folder, "src", group === "http" ? "main.ts" : "subject.ts"));
    writeFileSync(join(folder, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: [target] }));
    if (group === "pointers") {
        copyFileSync(join(dirname(ts), "../arena.ts"), join(folder, "src/arena.ts"));
    }
    if (target === "js") {
        javascript(folder, names);
    } else {
        handwritten(folder, group);
        await native(folder, names);
    }
}
