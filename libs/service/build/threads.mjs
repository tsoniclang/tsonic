import { readFileSync } from "node:fs";

function owner(module, name) {
    switch (module) {
        case "bridge/address":
            return ["network/address", name];
        case "bridge/socket":
            return ["network/socket", name];
        case "bridge/options":
            return ["network/socket", "setOption"];
        case "bridge/mode":
            return ["fs", "changeMode"];
        case "bridge/rights":
            return ["worker_threads/native", name];
        case "bridge/signal":
            return ["process", "signalSource"];
        case "process/native":
            return [module, name === "retireTerminal" ? "terminalState" : name];
        case "bridge/child":
            return ["child_process/system", name === "signalChild" || name === "reapChild" ? name : "startChild"];
        case "bridge/watch":
            return ["fs/watch", name === "watchNext" ? name : "watchOpen"];
        case "bridge/transfer":
            if (name === "watchPort") {
                return ["fs/watch", "watchOpen"];
            }
            if (name === "adoptParent") {
                return ["system/context", name];
            }
            return ["fs", name];
        case "bridge/queries":
            return ["os", "systemQuery"];
        case "bridge/io":
            return ["io", name === "release" ? "acquire" : name];
        case "descriptor":
            if (name === "statFile") {
                return ["fs", name];
            }
            if (name === "readAt" || name === "readSome") {
                return ["io", "read"];
            }
            if (name === "writeAt" || name === "writeSome") {
                return ["io", "write"];
            }
    }
    return [module, name];
}

export function threadRules(roots) {
    const modules = new Map();
    const threads = {};
    for (const [path, names] of Object.entries(roots)) {
        const module = path.slice("src/".length, -".ts".length);
        for (const name of names) {
            const [source, operation] = owner(module, name);
            if (!modules.has(source)) {
                const url = new URL("../../common/contracts/" + source + ".json", import.meta.url);
                modules.set(source, JSON.parse(readFileSync(url, "utf8")));
            }
            const thread = modules.get(source)[operation]?.thread;
            if (!["any", "program"].includes(thread)) {
                throw Error("Missing or unsupported thread for " + source + "." + operation);
            }
            const key = module.replaceAll("/", ".") + "." + name;
            if (Object.hasOwn(threads, key)) {
                throw Error("Repeated service root " + key);
            }
            threads[key] = thread;
        }
    }
    return threads;
}
