// The static archive is self-contained. Its directory is not evidence that a member defines a function.
export class Definitions {
    private functions: Map<string, boolean>;

    constructor() {
        this.functions = new Map<string, boolean>();
    }

    add(this: mut<Definitions>, name: string, callable: boolean): void {
        const unique = !this.functions.containsKey(name);
        this.functions.set(name, unique && callable);
    }

    defines(name: string): boolean {
        return this.functions.containsKey(name);
    }
    callable(name: string): boolean {
        return this.functions.get(name) ?? false;
    }
}

function invalid(): never {
    throw new Error("The archive contains a malformed or incompatible object.");
}

function half(data: Slice<uint8>, at: uint32): uint32 {
    if (at > data.len() || data.len() - at < 2) {
        invalid();
    }
    return uint32(data[at]) | (uint32(data[at + 1]) << 8);
}

function word(data: Slice<uint8>, at: uint32): uint32 {
    if (at > data.len() || data.len() - at < 4) {
        invalid();
    }
    return half(data, at) | (half(data, at + 2) << 16);
}

// An offset or extent in this file has to fit the input slice.
function size(data: Slice<uint8>, at: uint32): uint32 {
    const value = word(data, at);
    if (word(data, at + 4) !== 0 || value > data.len()) {
        invalid();
    }
    return value;
}

function fits(data: Slice<uint8>, at: uint32, length: uint32): void {
    if (at > data.len() || length > data.len() - at) {
        invalid();
    }
}

function terminated(data: Slice<uint8>, start: uint32, end: uint32): string {
    let at = start;
    while (at < end && data[at] !== 0) {
        at += 1;
    }
    if (at >= end) {
        invalid();
    }
    return fromBytes(data.slice(start, at)) ?? "";
}

function elfSymbols(data: Slice<uint8>, table: uint32, count: uint32, header: uint32, found: mut<Definitions>): void {
    const names = word(data, header + 40);
    if (names >= count || word(data, header + 56) !== 24 || word(data, header + 60) !== 0) {
        invalid();
    }
    const strings = table + names * 64;
    if (word(data, strings + 4) !== 3) {
        invalid();
    }
    const first = size(data, strings + 24);
    const length = size(data, strings + 32);
    fits(data, first, length);
    const start = size(data, header + 24);
    const bytes = size(data, header + 32);
    if (bytes % 24 !== 0) {
        invalid();
    }
    fits(data, start, bytes);
    for (let at = start; at < start + bytes; at += 24) {
        const info = uint32(data[at + 4]);
        const binding = info >> 4;
        const section = half(data, at + 6);
        if ((binding !== 1 && binding !== 2) || section === 0) {
            continue;
        }
        const offset = word(data, at);
        if (offset >= length) {
            invalid();
        }
        const name = terminated(data, first + offset, first + length);
        const visibility = uint32(data[at + 5]) & 3;
        const external = visibility === 0 || visibility === 3;
        const executable = section < count && (word(data, table + section * 64 + 8) & 4) !== 0;
        found.add(name, external && executable && (info & 15) === 2);
    }
}

function elf(data: Slice<uint8>, found: mut<Definitions>): void {
    if (
        data.len() < 64 ||
        word(data, 0) !== 0x464c457f ||
        data[4] !== 2 ||
        data[5] !== 1 ||
        data[6] !== 1 ||
        half(data, 16) !== 1 ||
        half(data, 18) !== 62 ||
        word(data, 20) !== 1 ||
        half(data, 52) !== 64 ||
        half(data, 58) !== 64
    ) {
        invalid();
    }
    const table = size(data, 40);
    const count = half(data, 60);
    if (count === 0 || table < 64) {
        invalid();
    }
    fits(data, table, count * 64);
    for (let i: uint32 = 0; i < count; i += 1) {
        const header = table + i * 64;
        const type = word(data, header + 4);
        if (type !== 8 && type !== 0) {
            fits(data, size(data, header + 24), size(data, header + 32));
        }
        if (type === 2) {
            elfSymbols(data, table, count, header, found);
        }
    }
}

function machSymbols(data: Slice<uint8>, command: uint32, code: Set<uint32>, found: mut<Definitions>): void {
    const table = word(data, command + 8);
    const count = word(data, command + 12);
    const first = word(data, command + 16);
    const length = word(data, command + 20);
    fits(data, first, length);
    if (count > 268435455) {
        invalid();
    }
    fits(data, table, count * 16);
    for (let i: uint32 = 0; i < count; i += 1) {
        const at = table + i * 16;
        // N_SECT | N_EXT, with neither N_STAB nor N_PEXT.
        if (data[at + 4] !== 15) {
            continue;
        }
        const offset = word(data, at);
        if (offset >= length) {
            invalid();
        }
        const raw = terminated(data, first + offset, first + length);
        const after = raw.after(raw.start(), "_");
        if (after !== null) {
            found.add(raw.slice(after), code.contains(uint32(data[at + 5])));
        }
    }
}

function mach(data: Slice<uint8>, found: mut<Definitions>): void {
    if (data.len() < 32 || word(data, 0) !== 0xfeedfacf || word(data, 4) !== 0x0100000c || word(data, 12) !== 1) {
        invalid();
    }
    const count = word(data, 16);
    const length = word(data, 20);
    fits(data, 32, length);
    let code = new Set<uint32>();
    let sections: uint32 = 0;
    let symbols: uint32 | null = null;
    let at: uint32 = 32;
    for (let i: uint32 = 0; i < count; i += 1) {
        fits(data, at, 8);
        const command = word(data, at);
        const bytes = word(data, at + 4);
        if (bytes < 8 || bytes > 32 + length - at) {
            invalid();
        }
        if (command === 2) {
            if (bytes < 24 || symbols !== null) {
                invalid();
            }
            symbols = at;
        }
        if (command === 25) {
            if (bytes < 72) {
                invalid();
            }
            const number = word(data, at + 64);
            if (number > 53687090 || number * 80 !== bytes - 72) {
                invalid();
            }
            for (let index: uint32 = 0; index < number; index += 1) {
                const area = at + 72 + index * 80;
                sections += 1;
                if ((word(data, area + 64) & 0x80000400) === 0) {
                    continue;
                }
                fits(data, word(data, area + 48), size(data, area + 40));
                code.insert(sections);
            }
        }
        at += bytes;
    }
    if (at !== 32 + length) {
        invalid();
    }
    if (symbols !== null) {
        machSymbols(data, symbols, code, found);
    }
}

function decimal(data: Slice<uint8>): uint32 {
    let value: uint32 = 0;
    let end = false;
    if (data.len() === 0 || data[0] === 32) {
        invalid();
    }
    for (const byte of data) {
        if (byte === 32) {
            end = true;
            continue;
        }
        if (end || byte < 48 || byte > 57 || value > 429496729 || (value === 429496729 && byte > 53)) {
            invalid();
        }
        value = value * 10 + (uint32(byte) - 48);
    }
    return value;
}

function member(header: Slice<uint8>, data: Slice<uint8>, linux: boolean, found: mut<Definitions>): void {
    const name = fromBytes(header.slice(0, 16)) ?? "";
    if (name.startsWith("/ ") || name.startsWith("// ") || name.startsWith("/SYM64/ ")) {
        return;
    }
    let start: uint32 = 0;
    if (name.startsWith("#1/")) {
        start = decimal(header.slice(3, 16));
        fits(data, 0, start);
        let end: uint32 = 0;
        while (end < start && data[end] !== 0) {
            end += 1;
        }
        const memberName = fromBytes(data.slice(0, end)) ?? "";
        if (
            memberName === "__.SYMDEF" ||
            memberName === "__.SYMDEF SORTED" ||
            memberName === "__.SYMDEF_64" ||
            memberName === "__.SYMDEF_64 SORTED"
        ) {
            return;
        }
    } else if (name.startsWith("__.SYMDEF ") || name.startsWith("__.SYMDEF/")) {
        return;
    }
    if (linux) {
        elf(data.slice(start), found);
    } else {
        mach(data.slice(start), found);
    }
}

export function definitions(data: Slice<uint8>, linux: boolean): Definitions {
    // Reject thin archives. Only embedded members are build inputs of this package.
    if (data.len() < 8 || (fromBytes(data.slice(0, 8)) ?? "") !== "!<arch>\n") {
        invalid();
    }
    let found = new Definitions();
    let at: uint32 = 8;
    while (at < data.len()) {
        fits(data, at, 60);
        if (data[at + 58] !== 96 || data[at + 59] !== 10) {
            invalid();
        }
        const length = decimal(data.slice(at + 48, at + 58));
        const start = at + 60;
        fits(data, start, length);
        member(data.slice(at, start), data.slice(start, start + length), linux, found);
        at = start + length;
        if (length % 2 === 1) {
            if (at === data.len() || data[at] !== 10) {
                invalid();
            }
            at += 1;
        }
    }
    return move(found);
}
