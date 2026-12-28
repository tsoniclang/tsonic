import { DirectoryPage } from "common:fs/types";

function length(bytes: Slice<uint8>, at: uint32): uint64 {
    let size: uint64 = 0;
    for (let i: uint32 = 8; i !== 0; i -= 1) {
        size = (size << 8) | uint64(bytes[at + i - 1]);
    }
    return size;
}

function valid(kind: uint8): boolean {
    return kind === 0 || kind === 1 || kind === 2 || kind === 4 ||
        kind === 6 || kind === 8 || kind === 10 || kind === 12;
}

export function linkText(bytes: Slice<uint8>): string {
    const text = string.fromBytes(bytes);
    if (text === null) throw new Error("Invalid UTF-8 in a file result");
    return text;
}

// Each entry is a byte count, one kind byte, then exactly that many name bytes.
export function directoryResult(bytes: Slice<uint8>): DirectoryPage {
    let names: string[] = [];
    let kinds: uint8[] = [];
    let at: uint32 = 0;
    while (at < bytes.count) {
        if (bytes.count - at < 9) throw new Error("Incomplete directory entry");
        const size = length(bytes, at);
        const kind = bytes[at + 8];
        at += 9;
        if (!valid(kind)) throw new Error("Invalid directory entry kind");
        if (size === 0 || size > uint64(bytes.count - at)) throw new Error("Invalid directory entry length");
        const end = at + uint32(size);
        const name = linkText(bytes.slice(at, end));
        if (name === "." || name === ".." || name.find("/") !== null || name.find("\x00") !== null) {
            throw new Error("Invalid directory entry name");
        }
        names.add(name);
        kinds.add(kind);
        at = end;
    }
    return new DirectoryPage(move(names), move(kinds));
}
