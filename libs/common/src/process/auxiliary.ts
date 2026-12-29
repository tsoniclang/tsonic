import { executor, slot } from "../threads";
import { readBytes } from "../fs/files";

export class Scales {
    readonly page: int64;
    readonly ticks: int64;

    constructor(page: int64, ticks: int64) {
        this.page = page;
        this.ticks = ticks;
    }
}

function word(data: Slice<uint8>, start: uint32, width: uint32, little: boolean): uint64 {
    let value: uint64 = 0;
    for (let i: uint32 = 0; i < width; i += 1) {
        const index = little ? width - 1 - i : i;
        value = value * 256 + uint64(data[start + index]);
    }
    return value;
}

// Only the ELF program header entry size, page size and clock frequency are scalars here.
function layout(data: Slice<uint8>, width: uint32, little: boolean): Scales | null {
    const stride = width * 2;
    if (data.len() % stride !== 0) {
        return null;
    }
    let header = false;
    let page: int64 = 0;
    let ticks: int64 = 0;
    for (let at: uint32 = 0; at < data.len(); at += stride) {
        const tag = word(data, at, width, little);
        if (tag === 0) {
            if (!header || page === 0 || ticks === 0 || at + stride !== data.len()) {
                return null;
            }
            return new Scales(page, ticks);
        }
        if (tag !== 4 && tag !== 6 && tag !== 17) {
            continue;
        }
        const n = word(data, at + width, width, little);
        if (n === 0 || n > 9223372036854775807) {
            return null;
        }
        if (tag === 4) {
            const expected: uint64 = width === 8 ? 56 : 32;
            if (header || n !== expected) {
                return null;
            }
            header = true;
        } else if (tag === 6) {
            if (page !== 0) {
                return null;
            }
            page = int64(n);
        } else {
            if (ticks !== 0) {
                return null;
            }
            ticks = int64(n);
        }
    }
    return null;
}

export function auxiliary(data: Slice<uint8>): Scales {
    let result: Scales | null = null;
    for (let width: uint32 = 4; width <= 8; width *= 2) {
        for (let order: uint32 = 0; order < 2; order += 1) {
            const found = layout(data, width, order === 0);
            if (found === null) {
                continue;
            }
            if (result !== null) {
                throw new Error("Ambiguous auxiliary vector");
            }
            result = move(found);
        }
    }
    if (result === null) {
        throw new Error("Invalid auxiliary vector");
    }
    return move(result);
}

function readScales(): Scales {
    return auxiliary(readBytes("/proc/self/auxv"));
}

export function clockTicks(): int64 {
    return slot<Scales>(executor, readScales).value.ticks;
}
export function pageSize(): int64 {
    return slot<Scales>(executor, readScales).value.page;
}
