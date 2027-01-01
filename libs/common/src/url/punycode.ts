import {
    next as textNext,
    code as textCode,
    characterCount,
    end,
    findLast,
    fromBytes,
    fromCode,
    join,
    slice,
    start,
} from "../text";
// RFC 3492. A scalar gap times a uint32 input length fits in uint64.
function adapt(delta: uint64, size: uint64, initial: boolean): uint64 {
    let value = initial ? delta / 700 : delta / 2;
    value += value / size;
    let bias: uint64 = 0;
    while (value > 455) {
        value /= 35;
        bias += 36;
    }
    return bias + (36 * value) / (value + 38);
}

function threshold(k: uint64, bias: uint64): uint64 {
    if (k <= bias) {
        return 1;
    }
    if (k >= bias + 26) {
        return 26;
    }
    return k - bias;
}

function symbol(value: uint64): uint8 {
    return uint8(value < 26 ? value + 97 : value + 22);
}

function write(bytes: mut<uint8[]>, value: uint64, bias: uint64): void {
    let n = value;
    for (let k: uint64 = 36; ; k += 36) {
        const t = threshold(k, bias);
        if (n < t) {
            bytes.push(symbol(n));
            return;
        }
        bytes.push(symbol(t + ((n - t) % (36 - t))));
        n = (n - t) / (36 - t);
    }
}

export function encode(label: string): string {
    let bytes: uint8[] = [];
    for (const c of label) {
        if (c.code < 128) {
            bytes.push(uint8(c.code));
        }
    }
    const basic = uint64(bytes.len());
    let done = basic;
    const total = uint64(label.characterCount());
    if (done === total) {
        return label;
    }
    if (basic !== 0) {
        bytes.push(45);
    }
    let bias: uint64 = 72;
    let delta: uint64 = 0;
    let next: uint32 = 128;
    while (done < total) {
        let least: uint32 = 0x110000;
        for (const c of label) {
            if (c.code >= next && c.code < least) {
                least = c.code;
            }
        }
        delta += uint64(least - next) * (done + 1);
        next = least;
        for (const c of label) {
            if (c.code < next) {
                delta += 1;
            }
            if (c.code === next) {
                write(bytes, delta, bias);
                bias = adapt(delta, done + 1, done === basic);
                delta = 0;
                done += 1;
            }
        }
        delta += 1;
        next += 1;
    }
    return "xn--" + (fromBytes(bytes) ?? "");
}

function digit(code: uint32): uint64 {
    if (code >= 97 && code <= 122) {
        return uint64(code - 97);
    }
    if (code >= 48 && code <= 57) {
        return uint64(code - 22);
    }
    return 36;
}

export function decode(payload: string): string | null {
    let values: uint32[] = [];
    const delimiter = payload.findLast("-");
    let at = payload.start();
    if (delimiter !== null) {
        if (delimiter.compare(at) === 0) {
            return null;
        }
        for (const c of payload.slice(at, delimiter)) {
            if (c.code >= 128) {
                return null;
            }
            values.push(c.code);
        }
        at = payload.textNext(delimiter) ?? payload.end();
    }
    if (at.compare(payload.end()) === 0) {
        return null;
    }
    let bias: uint64 = 72;
    let next: uint64 = 128;
    let i: uint64 = 0;
    while (at.compare(payload.end()) !== 0) {
        const start = i;
        const size = uint64(values.len()) + 1;
        const limit = (0x110000 - next) * size - 1;
        let weight: uint64 = 1;
        for (let k: uint64 = 36; ; k += 36) {
            const value = digit(payload.textCode(at) ?? 0);
            if (value === 36 || i > limit || value > (limit - i) / weight) {
                return null;
            }
            i += value * weight;
            at = payload.textNext(at) ?? payload.end();
            const t = threshold(k, bias);
            if (value < t) {
                break;
            }
            if (weight > 0xffffffffffffffff / (36 - t)) {
                return null;
            }
            weight *= 36 - t;
        }
        bias = adapt(i - start, size, start === 0);
        next += i / size;
        if (next >= 0xd800 && next <= 0xdfff) {
            return null;
        }
        i %= size;
        values.insert(uint32(i), uint32(next));
        i += 1;
    }
    let parts: string[] = [];
    for (const c of values) {
        parts.push(fromCode(c) ?? "");
    }
    return parts.join("");
}
