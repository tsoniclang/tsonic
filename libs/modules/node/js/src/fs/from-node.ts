// What the host reports, converted to the portable value classes.
import { Stats as NodeStats, Dirent as NodeDirent } from "fs";
import { Dirent, StatFs, Stats } from "./stats";

export type StatFsRecord = {
    type: int64,
    bsize: int64,
    blocks: int64,
    bfree: int64,
    bavail: int64,
    files: int64,
    ffree: int64
};

export function toStats(found: NodeStats): Stats {
    // Node has rounded a larger size already.
    const size = found.size();
    if (size > 9007199254740991) {
        throw new Error("ERR_OUT_OF_RANGE: The size of the file must be at most 9007199254740991");
    }
    return new Stats(
        int64(size),
        found.mtimeMs(),
        found.isFile(),
        found.isDirectory(),
        found.isSymbolicLink()
    );
}

export function toDirent(entry: NodeDirent): Dirent {
    const name = entry.name();
    if (!is<string>(name)) {throw new Error("ERR_INVALID_ARG_TYPE: A UTF-8 directory entry must have a text name");}
    return new Dirent(
        name, entry.parentPath(), entry.isFile(), entry.isDirectory(),
        entry.isSymbolicLink(), entry.isFIFO(), entry.isSocket(),
        entry.isBlockDevice(), entry.isCharacterDevice()
    );
}

export function toStatFs(found: StatFsRecord): StatFs {
    return new StatFs(
        found.type,
        found.bsize,
        found.blocks,
        found.bfree,
        found.bavail,
        found.files,
        found.ffree
    );
}

export function toDirents(records: NodeDirent[]): Dirent[] {
    let result: Dirent[] = [];
    result.reserve(records.len());
    for (const entry of records) {
        result.push(toDirent(entry));
    }
    return move(result);
}

export function validateMode(mode: uint32): void {
    if (mode > 2147483647) {throw new Error("ERR_OUT_OF_RANGE: The mode must fit a signed 32-bit integer");}
}

export function validateLength(length: int64): void {
    if (length < 0 || length > 9007199254740991) {
        throw new Error("ERR_OUT_OF_RANGE: The length must be between 0 and 9007199254740991");
    }
}

export function validatePosition(position: int64 | null): void {
    if (position !== null && (position < 0 || position > 9007199254740991)) {
        throw new Error("ERR_OUT_OF_RANGE: The position must be between 0 and 9007199254740991");
    }
}
