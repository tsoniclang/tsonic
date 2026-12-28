export function statRecord(found) {
    return {
        size: found.size,
        mtimeMs: found.mtimeMs,
        file: found.isFile(),
        folder: found.isDirectory(),
        link: found.isSymbolicLink()
    };
}

export function entryRecord(entry) {
    return {
        name: entry.name,
        parentPath: entry.parentPath,
        file: entry.isFile(),
        folder: entry.isDirectory(),
        link: entry.isSymbolicLink(),
        fifo: entry.isFIFO(),
        socket: entry.isSocket(),
        blockDevice: entry.isBlockDevice(),
        characterDevice: entry.isCharacterDevice()
    };
}
