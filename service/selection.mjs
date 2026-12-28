import { network } from "./network.mjs";
import { threadRules } from "./threads.mjs";

const sockets = network({ resolution: true, sockets: true });

// Producer project roots. Keep this list out of the installed package.
export const roots = {
    ...sockets.roots,
    "src/clock.ts": ["now"],
    "src/descriptor.ts": ["readAt", "writeAt", "readSome", "writeSome", "statFile", "waitReady"],
    "src/fs.ts": [
        "statNumbers", "readLink", "removeFile", "removeFolder",
        "removeTree", "rename", "createDirectory",
        "changeOwner", "accessPath", "changeTimes", "fileSystemNumbers", "directoryEntries",
        "open", "statFile", "truncateOpen", "syncFile"
    ],
    "src/process.ts": [
        "programArguments", "executablePath", "changeDirectory", "abortProgram", "finishProgram",
        "processNumber", "identityNumber", "signalProcess", "setNumber", "groupNumbers",
        "setSupplementary", "initializeGroups", "addressLimit", "resourceNumbers", "taskSnapshot", "accountNumber",
        "fileMask", "signalSource", "releaseSignal"
    ],
    "src/date.ts": ["zone"],
    "src/process/native.ts": ["terminal", "terminalState", "updateRawMode", "retireTerminal"],
    "src/bridge/signal.ts": ["signalSource"],
    "src/bridge/io.ts": ["standard", "close", "acquire", "release", "descriptor", "read", "write", "waitReady"],
    "src/bridge/mode.ts": ["pathMode", "endpointMode"],
    "src/worker_threads/native.ts": ["channelPair", "sendHandles", "receiveHandles"],
    "src/bridge/rights.ts": ["channelPair", "sendHandles", "receiveHandles"],
    "src/system/context.ts": ["workingFolder", "environment", "adoptParent"],
    "src/os.ts": [
        "targetArchitecture", "processors", "accountDetails", "networkSnapshot", "kernelSnapshot",
        "priority", "vmPages", "nativeCpus"
    ],
    "src/bridge/queries.ts": ["capacity", "bootTime", "load"],
    "src/bridge/watch.ts": ["watchOpen", "watchPort", "watchNext", "retireWatch"],
    "src/bridge/child.ts": ["begin", "ports", "numbers", "signalChild", "reapChild", "retireChild"],
    "src/bridge/transfer.ts": ["open", "watchPort", "adoptParent"]
};

export const bindings = {
    threads: threadRules(roots),
    dependencies: ["node_modules/@tsonic/platform-rust"],
    resources: [
        { retire: "bridge.io.close", closed: { kind: "Other", code: "EBADF", message: "Closed endpoint" } },
        { retire: "bridge.io.release", closed: { kind: "Other", code: "EBADF", message: "Closed lease" } },
        { retire: "bridge.child.retireChild", closed: { kind: "Other", code: "EBADF", message: "Closed child" } },
        { retire: "process.native.retireTerminal", closed: { kind: "Other", code: "EBADF", message: "Closed terminal state" } },
        { retire: "bridge.watch.retireWatch", closed: { kind: "Other", code: "EBADF", message: "Closed watch" } }
    ],
    sources: {
        fs: "consumer/fs.ts",
        "fs/watch": "consumer/fs/watch.ts",
        "child_process/plan": "node_modules/@tsonic/platform-rust/src/child_process/plan.ts",
        "child_process/system": "consumer/child_process/system.ts",
        os: "consumer/os.ts",
        "system/queries": "node_modules/@tsonic/platform-rust/src/system/queries.ts",
        transfer: "consumer/transfer.ts",
        ...Object.fromEntries(Object.entries(sockets.sources).map(([key, path]) =>
            [key, path.startsWith("src/") ? "node_modules/@tsonic/platform-rust/" + path : path]))
    },
    readers: { ...sockets.readers, fs: "bridge/files", "bridge/io": "io", os: "bridge/os" },
    internal: [
        ...sockets.internal, "bridge/files", "bridge/mode", "bridge/transfer", "bridge/rights", "bridge/watch",
        "system/queries", "bridge/queries", "bridge/os", "child_process/plan", "bridge/child", "bridge/signal"
    ]
};
