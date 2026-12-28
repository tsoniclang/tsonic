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
        "setSupplementary", "initializeGroups", "addressLimit", "resourceNumbers", "taskSnapshot", "accountNumber"
    ],
    "src/date.ts": ["zone"],
    "src/process/native.ts": ["terminal"],
    "src/bridge/io.ts": ["standard", "close", "acquire", "release", "descriptor", "read", "write", "waitReady"],
    "src/bridge/mode.ts": ["pathMode", "endpointMode"],
    "src/worker_threads/native.ts": ["channelPair", "receiveHandles"],
    "src/bridge/rights.ts": ["channelPair", "receiveHandles"],
    "src/bridge/transfer.ts": ["open"]
};

export const bindings = {
    threads: threadRules(roots),
    dependencies: ["node_modules/@tsonic/platform-rust"],
    resources: [
        { retire: "bridge.io.close", closed: { kind: "Other", code: "EBADF", message: "Closed endpoint" } },
        { retire: "bridge.io.release", closed: { kind: "Other", code: "EBADF", message: "Closed lease" } }
    ],
    sources: {
        fs: "consumer/fs.ts",
        transfer: "consumer/transfer.ts",
        ...Object.fromEntries(Object.entries(sockets.sources).map(([key, path]) =>
            [key, path.startsWith("src/") ? "node_modules/@tsonic/platform-rust/" + path : path]))
    },
    readers: { ...sockets.readers, fs: "bridge/files", "bridge/io": "io" },
    internal: [...sockets.internal, "bridge/files", "bridge/mode", "bridge/transfer", "bridge/rights"]
};
