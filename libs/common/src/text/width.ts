export function utf8Width(code: uint32): uint32 {
    if (code < 0x80) {
        return 1;
    }
    if (code < 0x800) {
        return 2;
    }
    if (code < 0x10000) {
        return 3;
    }
    return 4;
}

export function utf8Length(text: string): uint32 {
    let count: uint32 = 0;
    for (const c of text) {
        count += utf8Width(c.code);
    }
    return count;
}
