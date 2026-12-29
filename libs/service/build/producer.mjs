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
    "process/native": ["Terminal"],
};

// Both native consumers and the Rust executable use these common owners.
function owner(module, name) {
    if (module === "bridge/child") {
        return "common:child_process/bridge";
    }
    if (module === "bridge/watch") {
        return "common:fs/bridge";
    }
    if (module === "process" && ["fileMask", "replaceMask", "releaseSignal"].includes(name)) {
        return "common:process/host";
    }
    if (module === "os" && ["vmPages", "nativeCpus", "networkSnapshot"].includes(name)) {
        return "common:os/host";
    }
    return "platform:" + module;
}

function signalSource(module) {
    const descriptor = module === "bridge/signal";
    const subscribe = descriptor ? "signalDescriptor" : "signalSource";
    const source = descriptor ? "common:process/subscriptions" : "common:process/host";
    const result = descriptor ? "int32" : "Endpoint";
    return [
        'import { nativeCode } from "common:process/native-code";',
        "import { " + subscribe + ' as subscribe } from "' + source + '";',
        ...(descriptor ? [] : ['import { Endpoint } from "platform:io";']),
        "export function signalSource(number: int32): " + result + " {",
        "    return subscribe(number, nativeCode);",
        "}",
    ];
}

export function producerSource(module, names) {
    const lines = [];
    for (const name of records[module] ?? []) {
        lines.push("import type { " + name + " as Shape" + name + ' } from "' + owner(module, name) + '";');
        lines.push("export type " + name + " = Shape" + name + ";");
    }
    const groups = new Map();
    for (const name of names) {
        if (name === "signalSource") {
            lines.push(...signalSource(module));
        } else if (module === "bridge/transfer" && name === "watchPort") {
            lines.push('export { watchDescriptor as watchPort } from "common:fs/bridge";');
        } else {
            const path = owner(module, name);
            if (!groups.has(path)) {
                groups.set(path, []);
            }
            groups.get(path).push(name);
        }
    }
    for (const [path, group] of groups) {
        lines.push("export { " + group.join(", ") + ' } from "' + path + '";');
    }
    return lines.join("\n") + "\n";
}

export function createProducer(directory) {
    mkdirSync(directory);
    for (const path of Object.values(bindings.sources)) {
        if (!path.startsWith("consumer/")) {
            continue;
        }
        const file = join(directory, path);
        mkdirSync(dirname(file), { recursive: true });
        copyFileSync(join(import.meta.dirname, "../../platform/rust", path), file, constants.COPYFILE_EXCL);
    }
    for (const path of ["package.json", "Cargo.toml", "Cargo.lock"]) {
        copyFileSync(join(import.meta.dirname, "../producer", path), join(directory, path), constants.COPYFILE_EXCL);
    }
    for (const [path, names] of Object.entries(roots)) {
        const module = path.slice("src/".length, -".ts".length);
        const file = join(directory, path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, producerSource(module, names), { flag: "wx" });
    }
    const settings = { targets: { rust: { exports: roots } } };
    writeFileSync(join(directory, "tsonic.json"), JSON.stringify(settings, null, 4) + "\n", { flag: "wx" });
}
