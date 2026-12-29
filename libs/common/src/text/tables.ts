// Each row starts with its count. Property rows contain pairs, fold rows scalars.
export function words(text: string): uint32[] {
    let values: uint32[] = [];
    let size: uint32 = 0;
    let value: uint32 = 0;
    for (const c of text) {
        value = value * 36 + (c.code <= char("9").code ? c.code - char("0").code : c.code - char("a").code + 10);
        size += 1;
        if (size === 4) {
            values.push(value);
            value = 0;
            size = 0;
        }
    }
    return move(values);
}

export function includes(ranges: Slice<uint32>, offset: uint32, c: uint32): boolean {
    let start = offset + 1;
    let end = start + 2 * ranges[offset];
    while (start < end) {
        const mid = start + 2 * ((end - start) / 4);
        if (c < ranges[mid]) {
            end = mid;
        } else if (c > ranges[mid + 1]) {
            start = mid + 2;
        } else {
            return true;
        }
    }
    return false;
}
