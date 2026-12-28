import { spawn } from "node:child_process";
import { accessSync, constants, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

export const targets = new Map([
    ["js", "@tsonic/javascript"], ["mojo", "@tsonic/mojo"],
    ["csharp", "@tsonic/csharp"], ["rust", "@tsonic/rust"],
]);

const platforms = [
    { os: "linux", cpu: "x64", libc: "glibc" },
    { os: "darwin", cpu: "arm64" },
    { os: "linux", cpu: "arm64", libc: "glibc", enabled: false },
];
export const hosts = platforms.filter(row => row.enabled !== false);
export const suffix = row => row.os + "-" + row.cpu;

export function select(os, cpu, libc) {
    const host = hosts.find(row => row.os === os && row.cpu === cpu && row.libc === libc);
    if (host) return host;
    const label = row => suffix(row) + (row.os === "linux" ? " " + (row.libc ?? "unknown libc") : "");
    throw new Error("Unsupported host " + label({ os, cpu, libc }) + ". Supported hosts: " + hosts.map(label).join(", ") + ".");
}

export function machine() {
    if (process.platform !== "linux") return select(process.platform, process.arch);
    const report = process.report.getReport();
    const libc = report.header.glibcVersionRuntime ? "glibc" : report.sharedObjects.some(name => name.includes("musl")) ? "musl" : undefined;
    return select(process.platform, process.arch, libc);
}

const manifest = folder => JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));

// Only local npm folders participate, including hoisted packages in a workspace.
export function installed(start, name) {
    for (let here = start;; here = dirname(here)) {
        const path = join(here, "node_modules", name);
        let folder;
        try {
            folder = realpathSync(path);
        } catch (error) {
            if (error.code !== "ENOENT") throw error;
        }
        if (folder) {
            const data = manifest(folder);
            if (data.name !== name) throw new Error("Expected " + name + " in " + folder + ".");
            return { folder, data };
        }
        if (dirname(here) === here) return null;
    }
}

// Package identity includes the real installation path, even at equal versions.
export function runtimeDependency(owner, name, previous) {
    const dependency = installed(owner.folder, name);
    const pin = owner.data.dependencies?.[name];
    if (!dependency || pin !== owner.data.version || dependency.data.version !== pin) {
        throw new Error(owner.data.name + " requires " + name + " at exactly " + owner.data.version + ".");
    }
    if (previous && previous.folder !== dependency.folder) {
        throw new Error("Two installed instances of " + name + ". Check the lock file and deduplicate the dependencies.");
    }
    return dependency;
}

// Wrappers share common. Each target follows its platform edge from that exact installation.
export function runtimeFor(backend, key, previous) {
    const common = runtimeDependency(backend, "@tsonic/common", previous);
    const platform = runtimeDependency(common, "@tsonic/platform-" + key);
    if (platform.data.dependencies?.["@tsonic/common"] !== undefined) {
        throw new Error(platform.data.name + " must not depend on @tsonic/common.");
    }
    return common;
}

export function executable(backend, host) {
    const { data, folder } = backend;
    const name = data.name + "-" + suffix(host);
    const required = data.optionalDependencies?.[name];
    const binary = installed(folder, name);
    if (!binary) {
        throw new Error("Missing " + name + ". Run npm install --include=optional in this project. Check for --omit=optional.");
    }
    if (!required || required !== data.version || binary.data.version !== required) {
        throw new Error(name + " has version " + binary.data.version + ", required " + data.version +
            ". Install again from the lock file with npm ci --include=optional.");
    }
    const entry = binary.data.exports?.["./compiler"];
    if (typeof entry !== "string" || !entry.startsWith("./") || entry.split("/").includes("..")) {
        throw new Error(name + " must export ./compiler.");
    }
    const path = join(binary.folder, entry);
    if (!statSync(path).isFile()) throw new Error("Expected an executable file at " + path + ".");
    accessSync(path, constants.X_OK);
    return path;
}

function start(path, args) {
    return new Promise((resolve, reject) => {
        const child = spawn(path, args, { stdio: "inherit" });
        const signals = ["SIGINT", "SIGTERM", "SIGHUP"].map(signal => {
            const forward = () => child.kill(signal);
            process.on(signal, forward);
            return () => process.off(signal, forward);
        });
        child.once("error", reject);
        child.once("close", (code, signal) => {
            for (const detach of signals) detach();
            resolve({ code, signal });
        });
    });
}

export async function run(programs, args) {
    for (const path of programs) {
        const { code, signal } = await start(path, args);
        if (signal) {
            process.kill(process.pid, signal);
            return;
        }
        if (code !== 0) {
            process.exitCode = code;
            return;
        }
    }
}

// A backend package contains this same module as its direct executable entry.
if (import.meta.main) {
    try {
        const folder = import.meta.dirname;
        const backend = { folder, data: manifest(folder) };
        const key = [...targets.keys()].find(key => targets.get(key) === backend.data.name);
        if (!key) throw new Error("Unknown backend " + backend.data.name + ".");
        const path = executable(backend, machine());
        runtimeFor(backend, key);
        await run([path], process.argv.slice(2));
    } catch (error) {
        console.error(error.message);
        process.exitCode = 3;
    }
}
