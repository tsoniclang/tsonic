import { fromBytes } from "../text";
function symbol(digit: uint32, url: boolean): uint8 {
    if (digit < 26) {
        return uint8(char("A").code + digit);
    }
    if (digit < 52) {
        return uint8(char("a").code + digit - 26);
    }
    if (digit < 62) {
        return uint8(char("0").code + digit - 52);
    }
    if (digit === 62) {
        return url ? 45 : 43;
    }
    return url ? 95 : 47;
}

export function encodeBytes(data: Slice<uint8>, url: boolean): string {
    let result: uint8[] = [];
    let pending: uint32 = 0;
    let bits: uint32 = 0;
    for (const value of data) {
        pending = (pending << 8) | uint32(value);
        bits += 8;
        while (bits >= 6) {
            bits -= 6;
            result.push(symbol((pending >> bits) & 63, url));
        }
    }
    if (bits !== 0) {
        result.push(symbol((pending << (6 - bits)) & 63, url));
    }
    if (!url) {
        while (result.len() % 4 !== 0) {
            result.push(61);
        }
    }
    return fromBytes(result) ?? "";
}

function digit(code: uint32, url: boolean, forgiving: boolean): uint32 {
    if (code >= 65 && code <= 90) {
        return code - 65;
    }
    if (code >= 97 && code <= 122) {
        return code - 97 + 26;
    }
    if (code >= 48 && code <= 57) {
        return code - 48 + 52;
    }
    if (((!url || forgiving) && code === char("+").code) || ((url || forgiving) && code === char("-").code)) {
        return 62;
    }
    if (((!url || forgiving) && code === char("/").code) || ((url || forgiving) && code === char("_").code)) {
        return 63;
    }
    return 64;
}

function decode(text: string, url: boolean, forgiving: boolean): uint8[] | null {
    let result: uint8[] = [];
    let pending: uint32 = 0;
    let bits: uint32 = 0;
    let pad: uint32 = 0;
    for (const code of text) {
        if (!url && (code.code === 9 || code.code === 10 || code.code === 12 || code.code === 13 || code.code === 32)) {
            continue;
        }
        if (code.code === char("=").code) {
            if (forgiving) {
                break;
            }
            if (url || pad === 2) {
                return null;
            }
            pad += 1;
            continue;
        }
        const d = digit(code.code, url, forgiving);
        if (forgiving && d === 64) {
            continue;
        }
        if (d === 64 || pad !== 0) {
            return null;
        }
        pending = (pending << 6) | d;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            result.push(uint8(pending >> bits));
            pending &= (uint32(1) << bits) - 1;
        }
    }
    if (!forgiving && (bits === 6 || (pad !== 0 && bits !== pad * 2) || (url && pending !== 0))) {
        return null;
    }
    return move(result);
}

export function decodeText(text: string, url: boolean): uint8[] | null {
    return decode(text, url, false);
}

export function decodeBuffer(text: string): uint8[] {
    const bytes = decode(text, false, true);
    if (bytes === null) {
        throw new Error("Unexpected Base64 rejection");
    }
    return move(bytes);
}
