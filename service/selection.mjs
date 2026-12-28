// Producer project roots. Keep this list out of the installed package.
export const roots = {
    "src/clock.ts": ["now"],
    "src/descriptor.ts": ["readAt", "writeAt", "readSome", "writeSome", "statFile", "waitReady"],
    "src/fs.ts": [
        "statNumbers", "readLink", "removeFile", "removeFolder",
        "removeTree", "rename", "createLink", "createDirectory",
        "changeOwner", "accessPath", "changeTimes", "fileSystemNumbers"
    ],
    "src/process/native.ts": ["terminal"]
};
