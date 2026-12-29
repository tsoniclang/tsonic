import { execFileSync } from "node:child_process";
import { constants, copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

function tool(name, args) {
    return execFileSync(name, args, { encoding: "utf8", timeout: 60000, maxBuffer: 32 * 1024 * 1024 });
}

export function symbols(file, dynamic, mac) {
    if (mac) {
        return tool("nm", ["-gjU", file]).split("\n").filter(Boolean);
    }
    const flags = dynamic ? ["-D"] : [];
    const names = tool("nm", [...flags, "-g", "--defined-only", "--format=posix", file]);
    return names
        .split("\n")
        .filter(line => /^\S+ [A-Za-z] /.test(line))
        .map(line => line.split(" ")[0]);
}

export function verify(file, expected, dynamic, mac) {
    const actual = symbols(file, dynamic, mac).sort();
    if (actual.length !== expected.length || actual.some((name, i) => name !== expected[i])) {
        const names = new Set(expected);
        const extra = actual.filter(name => !names.has(name));
        const missing = expected.filter(name => !actual.includes(name));
        throw Error(
            "Public symbol mismatch in " +
                file +
                ", extra " +
                extra.slice(0, 5) +
                ", missing " +
                missing.slice(0, 5) +
                ", count " +
                actual.length,
        );
    }
    const imports = tool("nm", [...(dynamic && !mac ? ["-D"] : []), "-u", file]);
    if (/\s_*(?:rust_|R[NIC]|ZN\d+(?:std|core|alloc))/m.test(imports)) {
        throw Error("Unresolved Rust implementation symbol in " + file);
    }
}

function machine(file, mac) {
    if (mac) {
        const arch = process.arch === "arm64" ? "arm64" : "x86_64";
        tool("lipo", [file, "-verify_arch", arch]);
        return;
    }
    const arch = process.arch === "arm64" ? "AArch64" : "Advanced Micro Devices X86-64";
    const text = tool("readelf", ["-h", file]);
    if (!text.includes("ELF64") || !text.includes(arch)) {
        throw Error("Wrong archive machine in " + file);
    }
}

function localize(input, output, temp, expected, mac) {
    const list = join(temp, "public.txt");
    const all = join(temp, "combined.o");
    const local = join(temp, "private.o");
    writeFileSync(list, expected.join("\n") + "\n", { flag: "wx" });
    if (mac) {
        tool("ld", ["-r", "-arch", process.arch === "arm64" ? "arm64" : "x86_64", "-all_load", input, "-o", all]);
        tool("nmedit", ["-s", list, "-o", local, all]);
        tool("libtool", ["-static", "-o", output, local]);
    } else {
        tool("ld", ["-r", "--whole-archive", input, "--no-whole-archive", "-o", all]);
        tool("objcopy", ["--keep-global-symbols=" + list, all, local]);
        tool("ar", ["rcsD", output, local]);
    }
}

// The author supplies a completed Cargo build. Never invoke a build on the consumer.
export function stageLibraries(result, artifacts, directory) {
    if (result.issues.length) {
        throw Error("Cannot stage an incomplete service");
    }
    const mac = process.platform === "darwin";
    if (!["linux", "darwin"].includes(process.platform) || !["arm64", "x64"].includes(process.arch)) {
        throw Error("Unsupported host machine");
    }
    const system = mac ? "macos" : "linux";
    const archive = result.facts.archives[system];
    if (!archive) {
        throw Error("No archive selected for " + system);
    }
    const expected = result.facts.bindings.map(entry => (mac ? "_" : "") + entry.symbol).sort();
    const root = resolve(directory);
    const temp = mkdtempSync(join(root, "objects-"));
    const library = join(temp, result.archive);
    const shared = resolve(artifacts.shared);
    machine(shared, mac);
    verify(shared, expected, true, mac);
    localize(resolve(artifacts.archive), library, temp, expected, mac);
    machine(library, mac);
    verify(library, expected, false, mac);
    const companion = archive.slice(0, -2) + (mac ? ".dylib" : ".so");
    mkdirSync(join(root, "package/lib", system), { recursive: true });
    copyFileSync(library, join(root, "package", archive), constants.COPYFILE_EXCL);
    copyFileSync(shared, join(root, "package", companion), constants.COPYFILE_EXCL);
    return { archive, companion, exports: expected.length };
}
