// Producer project roots. Keep this list out of the installed package.
export const roots = {
    "src/clock.ts": ["now"],
    "src/descriptor.ts": ["readAt", "writeAt", "readSome", "writeSome", "statFile", "waitReady"],
    "src/fs.ts": [
        "statNumbers", "readLink", "removeFile", "removeFolder",
        "removeTree", "rename", "createLink", "createDirectory",
        "changeOwner", "accessPath", "changeTimes", "fileSystemNumbers", "directoryEntries",
        "open", "statFile", "truncateOpen", "syncFile"
    ],
    "src/process.ts": [
        "programArguments", "executablePath", "changeDirectory", "abortProgram", "finishProgram",
        "processNumber", "identityNumber", "signalProcess", "setNumber", "groupNumbers",
        "setSupplementary", "initializeGroups", "addressLimit", "resourceNumbers", "taskSnapshot", "accountNumber"
    ],
    "src/system/accounts.ts": ["lookup", "resolve"],
    "src/date.ts": ["zone"],
    "src/process/native.ts": ["terminal"],
    "src/bridge/io.ts": ["standard", "close", "acquire", "release", "descriptor", "read", "write", "waitReady"],
    "src/bridge/mode.ts": ["pathMode", "endpointMode"],
    "src/bridge/transfer.ts": ["open"]
};

export const bindings = {
    dependencies: ["node_modules/@tsonic/platform-rust"],
    resources: [
        { retire: "bridge.io.close", closed: { kind: "Other", code: "EBADF", message: "Closed endpoint" } },
        { retire: "bridge.io.release", closed: { kind: "Other", code: "EBADF", message: "Closed lease" } }
    ],
    sources: { fs: "consumer/fs.ts" },
    readers: { fs: "bridge/files", "bridge/transfer": "transfer", "bridge/io": "io" },
    internal: ["bridge/files", "bridge/mode"]
};
