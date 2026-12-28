import { create_dir, metadata, read_dir, File, FileType } from "std::fs";
import { AlreadyExists } from "common:failure";
import { hostFailure } from "common:host-failure";
import { DirectoryPage } from "common:fs/types";

function kind(type: FileType): uint8 {
    if (type.is_file()) return 8;
    if (type.is_dir()) return 4;
    if (type.is_symlink()) return 10;
    if (type.is_fifo()) return 1;
    if (type.is_char_device()) return 2;
    if (type.is_block_device()) return 6;
    if (type.is_socket()) return 12;
    return 0;
}

export function entries(path: string): DirectoryPage {
    let names: string[] = [];
    let kinds: uint8[] = [];
    for (const entry of read_dir(path)) {
        const name = entry.file_name();
        const text = name.to_str();
        if (text === null) throw new Error("Directory entry is not valid UTF-8");
        names.add(text);
        kinds.add(kind(entry.file_type()));
    }
    return new DirectoryPage(move(names), move(kinds));
}

function installed(path: string): boolean {
    try {
        create_dir(path);
        return true;
    } catch (error) {
        const detail = hostFailure(error);
        if (detail !== null && is<AlreadyExists>(detail.kind) && metadata(path).is_dir()) return false;
        throw move(error);
    }
}

export function parents(path: string): string | null {
    if (path.isEmpty) {
        create_dir(path);
        return null;
    }
    let first: string | null = null;
    let start = path.start;
    while (true) {
        const slash = path.find("/", start);
        const end = slash ?? path.end;
        if (end !== start) {
            const prefix = path.slice(path.start, end);
            if (installed(prefix) && first === null) first = prefix;
        }
        if (slash === null) return first;
        start = slash.next() ?? path.end;
    }
}

function suffix(source: mut<File>): string {
    let result = "";
    let count: uint32 = 0;
    while (count < 6) {
        let bytes: uint8[1] = [0];
        source.read_exact(bytes);
        const byte = uint32(bytes[0]);
        if (byte >= 248) continue;
        const digit = byte % 62;
        const code: uint32 = digit < 10 ? 48 + digit : digit < 36 ? 65 + digit - 10 : 97 + digit - 36;
        result += string.fromCode(code) ?? "";
        count += 1;
    }
    return result;
}

export function temporary(prefix: string): string {
    let source = File.open("/dev/urandom");
    while (true) {
        const path = prefix + suffix(source);
        try {
            create_dir(path);
            return path;
        } catch (error) {
            const detail = hostFailure(error);
            if (detail === null || !is<AlreadyExists>(detail.kind)) throw move(error);
        }
    }
}
