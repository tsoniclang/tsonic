// Prepare local package directories. No install scripts or publication.
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { hosts, suffix, targets } from "./program.mjs";

function base(target, version) {
    const name = targets.get(target);
    if (!name || !/^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(version)) {
        throw new Error("Expected a known target and an exact version.");
    }
    return { name, version, license: "MIT" };
}

function write(folder, data) {
    writeFileSync(join(folder, "package.json"), JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
}

export function stageBackend(folder, target, version) {
    const data = base(target, version);
    const optionalDependencies = Object.fromEntries(hosts.map(host => [data.name + "-" + suffix(host), version]));
    mkdirSync(folder);
    for (const name of ["program.mjs", "LICENSE"]) copyFileSync(join(import.meta.dirname, name), join(folder, name));
    write(folder, { ...data, type: "module", exports: "./program.mjs", files: ["program.mjs"], optionalDependencies });
}

// The caller supplies a fresh installation tree with its executable, runtime and notices.
export function stageBinary(folder, target, version, host) {
    const data = base(target, version);
    if (!hosts.includes(host)) throw new Error("Expected a supported host.");
    const name = data.name + "-" + suffix(host), path = "bin/tsonic-" + target;
    chmodSync(join(folder, path), 0o755);
    const reader = join(folder, "node_modules/typescript/package.json");
    const bundled = target === "js" && existsSync(reader) ? {
        dependencies: { typescript: JSON.parse(readFileSync(reader, "utf8")).version },
        bundleDependencies: ["typescript"],
    } : {};
    write(folder, {
        ...data, ...bundled, name, os: [host.os], cpu: [host.cpu], libc: host.libc ? [host.libc] : undefined,
        files: [path, "share", "lib", "NOTICE*"], exports: { "./compiler": "./" + path },
    });
}

// Make an archive from the exact file list used at installation.
export function pack(source, destination) {
    const result = execFileSync("npm", ["pack", "--ignore-scripts", "--offline", "--json", "--pack-destination", destination], {
        cwd: source, encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
    });
    return join(destination, JSON.parse(result)[0].filename);
}
