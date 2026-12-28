// Producer project roots. Keep this list out of the installed package.
export const roots = {
    "src/clock.ts": ["now"],
    "src/descriptor.ts": ["readAt", "writeAt", "readSome", "writeSome", "statFile", "waitReady"],
    "src/fs.ts": [
        "statNumbers", "readLink", "removeFile", "removeFolder",
        "removeTree", "rename", "createLink", "createDirectory",
        "changeOwner", "accessPath", "changeTimes", "fileSystemNumbers", "directoryEntries"
    ],
    "src/process.ts": [
        "programArguments", "executablePath", "changeDirectory", "abortProgram", "finishProgram",
        "processNumber", "identityNumber", "signalProcess", "setNumber", "groupNumbers",
        "setSupplementary", "initializeGroups", "addressLimit", "resourceNumbers", "taskSnapshot", "accountNumber"
    ],
    "src/system/accounts.ts": ["lookup", "resolve"],
    "src/date.ts": ["zone"],
    "src/process/native.ts": ["terminal"],
    "src/bridge/transfer.ts": ["open"]
};

export const bindings = {
    dependencies: ["node_modules/@tsonic/platform-rust"],
    readers: { "bridge/transfer": "transfer" }
};
