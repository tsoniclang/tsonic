import { after, byteCount, slice, split, start } from "../text";
// Owns IPv4 addresses as the URL Standard reads them: decimal, octal or hexadecimal parts, and one to four of them.
import { hexValue } from "../text/hex";

// Numbers above this are all too large for an address, so they need not be exact.
const tooLarge: uint64 = 0x1_0000_0000;

function part(text: string): uint64 | null {
    if (text === "") {
        return null;
    }
    let radix: uint64 = 10;
    let digits = text;
    const prefix = text.after(text.start(), "0x") ?? text.after(text.start(), "0X");
    if (prefix !== null) {
        radix = 16;
        digits = text.slice(prefix);
    } else if (text.byteCount() > 1) {
        const rest = text.after(text.start(), "0");
        if (rest !== null) {
            radix = 8;
            digits = text.slice(rest);
        }
    }
    let value: uint64 = 0;
    for (const c of digits) {
        const digit = hexValue(c.code);
        if (digit < 0 || uint64(digit) >= radix) {
            return null;
        }
        value = value * radix + uint64(digit);
        if (value > tooLarge) {
            value = tooLarge;
        }
    }
    return value;
}

function parts(host: string): string[] {
    let list = host.split(".");
    if (list.len() > 1 && list[list.len() - 1] === "") {
        const last = list.pop();
    }
    return move(list);
}

// Whether the host has to be an IPv4 address, or is none.
export function endsInNumber(host: Slice<uint8>): boolean {
    let end = host.len();
    if (end > 0 && host[end - 1] === 46) {
        end -= 1;
    }
    let first = end;
    while (first > 0 && host[first - 1] !== 46) {
        first -= 1;
    }
    if (first === end) {
        return false;
    }
    // Decimal digits trigger IPv4 even if the octal interpretation later
    // fails. The only other numeric spelling starts with 0x, including 0x alone.
    if (end - first >= 2 && host[first] === 48 && (host[first + 1] === 120 || host[first + 1] === 88)) {
        for (let i = first + 2; i < end; i += 1) {
            if (hexValue(uint32(host[i])) < 0) {
                return false;
            }
        }
        return true;
    }
    for (let i = first; i < end; i += 1) {
        if (host[i] < 48 || host[i] > 57) {
            return false;
        }
    }
    return true;
}

// The address in its written form, or null.
export function parseIpv4(host: string): string | null {
    const list = parts(host);
    if (list.len() > 4) {
        return null;
    }
    let address: uint64 = 0;
    for (let i: uint32 = 0; i < list.len(); i += 1) {
        const value = part(list[i]);
        if (value === null) {
            return null;
        }
        if (i + 1 < list.len()) {
            if (value > 255) {
                return null;
            }
            address |= value << (8 * (3 - i));
        } else {
            if (value >= tooLarge >> (8 * i)) {
                return null;
            }
            address |= value;
        }
    }
    return `${(address >> 24) & 255}.${(address >> 16) & 255}.${(address >> 8) & 255}.${address & 255}`;
}
