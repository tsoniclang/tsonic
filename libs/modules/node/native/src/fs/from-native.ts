// Path and handle metadata share the first four fields.
import { normalizeEncoding } from "../buffer/encoding";
import { validateTextEncoding } from "./options";
import { Dirent, Stats } from "./stats";

export function toStats(found: Slice<int64>): Stats {
    const size = found[1];
    // The kind of the entry, the bits of `S_IFMT`.
    const kind = found[0] & 61440;
    const mtimeMs = float64(found[2]) * 1000.0 + float64(found[3]) / 1000000.0;
    return new Stats(size, mtimeMs, kind === 32768, kind === 16384, kind === 40960);
}

export function dirent(name: owned<string>, parent: owned<string>, kind: uint8): Dirent {
    return new Dirent(
        name,
        parent,
        kind === 8,
        kind === 4,
        kind === 10,
        kind === 1,
        kind === 12,
        kind === 6,
        kind === 2,
    );
}

export function validateLength(length: int64): void {
    if (length < 0) {
        throw new Error("ERR_OUT_OF_RANGE: The length cannot be negative");
    }
}

export function validatePosition(position: int64 | null): void {
    if (position !== null && position < 0) {
        throw new Error("ERR_OUT_OF_RANGE: The position cannot be negative");
    }
}

export function fileEncoding(encoding: string): string {
    validateTextEncoding(encoding);
    try {
        return normalizeEncoding(encoding);
    } catch {
        throw new Error("ERR_INVALID_ARG_VALUE: Unknown file encoding " + encoding);
    }
}
