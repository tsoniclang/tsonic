import { constants, copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { bindings, roots } from "./selection.mjs";

const records = {
    "bridge/address": ["AddressData"],
    "bridge/socket": ["PacketData"],
    "bridge/rights": ["Packet"],
    "bridge/watch": ["WatchRecord"],
    "bridge/child": ["Request", "Ports", "Numbers"],
    "bridge/queries": ["Capacity", "BootTime", "Load", "MachineReply"],
    "os": ["VmPages", "Account", "CpuSample", "InterfaceAddress", "Interfaces"],
    "worker_threads/native": ["Packet"],
    "fs": ["Entries"],
    "process": ["Resources", "TaskInfo"],
    "date": ["Zone"],
    "process/native": ["Terminal"]
};

function source(module, names) {
    const lines = [];
    for (const name of records[module] ?? []) {
        lines.push('import type { ' + name + ' as Shape' + name + ' } from "platform:' + module + '";');
        lines.push('export type ' + name + ' = Shape' + name + ';');
    }
    lines.push('export { ' + names.join(", ") + ' } from "platform:' + module + '";');
    return lines.join("\n") + "\n";
}

export function createProducer(directory) {
    mkdirSync(directory);
    for (const path of Object.values(bindings.sources)) {
        if (!path.startsWith("consumer/")) continue;
        const file = join(directory, path);
        mkdirSync(dirname(file), { recursive: true });
        copyFileSync(join(import.meta.dirname, "../platform-rust", path), file, constants.COPYFILE_EXCL);
    }
    for (const path of ["package.json", "Cargo.toml", "Cargo.lock"]) {
        copyFileSync(join(import.meta.dirname, "producer", path), join(directory, path), constants.COPYFILE_EXCL);
    }
    for (const [path, names] of Object.entries(roots)) {
        const module = path.slice("src/".length, -".ts".length);
        const file = join(directory, path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, source(module, names), { flag: "wx" });
    }
    const settings = { targets: { rust: { exports: roots } } };
    writeFileSync(join(directory, "tsonic.json"), JSON.stringify(settings, null, 4) + "\n", { flag: "wx" });
}
