import { Writer } from "../writer";
import { findMatches } from "../matches";
import { Alphabet } from "./alphabet";
import { power } from "./bits";
import { insertCode, copyCode, insertBase, copyBase, insertWidth, copyWidth } from "./commands";

function command(insert: uint32, length: uint32): uint32 {
    let ic: uint32 = 0;
    let cc: uint32 = 0;
    while (ic < 23 && insert >= insertBase(ic + 1)) {
        ic += 1;
    }
    while (cc < 23 && length >= copyBase(cc + 1)) {
        cc += 1;
    }
    // Only the first 128 symbols use implicit distance zero.
    for (let base: uint32 = 128; base < 704; base += 64) {
        if (insertCode(base) === (ic & 24) && copyCode(base) === (cc & 24)) {
            return base + ((ic & 7) << 3) + (cc & 7);
        }
    }
    throw new Error("Brotli command outside length table");
}

function offset(distance: uint32): uint32 {
    const value = distance + 3;
    let bits: uint32 = 1;
    while (power(bits + 2) <= value) {
        bits += 1;
    }
    return 16 + (bits - 1) * 2 + ((value >> bits) & 1);
}

function emit(
    out: mut<Writer>,
    raw: Slice<uint8>,
    literals: Alphabet,
    commands: Alphabet,
    at: uint32,
    until: uint32,
    length: uint32,
): void {
    const symbol = command(until - at, length);
    const ic = insertCode(symbol);
    const cc = copyCode(symbol);
    commands.write(out, symbol);
    out.put(until - at - insertBase(ic), insertWidth(ic));
    out.put(length - copyBase(cc), copyWidth(cc));
    for (let i = at; i < until; i += 1) {
        literals.write(out, uint32(raw[i]));
    }
}

export function encode(out: mut<Writer>, raw: Slice<uint8>, quality: uint32, mode: int32): void {
    const candidates = power(quality / 2);
    const depth = mode === 1 ? candidates * 2 : candidates;
    const stride: uint32 = quality < 2 && mode !== 2 ? 2 : 1;
    const matches = findMatches(raw, depth, stride);
    let bytes: uint32[] = [];
    let pairs: uint32[] = [];
    let offsets: uint32[] = [];
    bytes.resize(256, 0);
    pairs.resize(704, 0);
    offsets.resize(64, 0);
    let at: uint32 = 0;
    for (const next of matches) {
        pairs[command(next.at - at, next.length)] += 1;
        offsets[offset(next.distance)] += 1;
        for (let i = at; i < next.at; i += 1) {
            bytes[uint32(raw[i])] += 1;
        }
        at = next.at + next.length;
    }
    if (at < raw.len()) {
        pairs[command(raw.len() - at, 2)] += 1;
        for (let i = at; i < raw.len(); i += 1) {
            bytes[uint32(raw[i])] += 1;
        }
    }
    const literals = new Alphabet(bytes);
    const commands = new Alphabet(pairs);
    const distances = new Alphabet(offsets);
    out.put(0, 9);
    out.put(mode === 1 ? 2 : mode === 2 ? 3 : 0, 2);
    out.put(0, 2);
    literals.describe(out);
    commands.describe(out);
    distances.describe(out);

    at = 0;
    for (const next of matches) {
        emit(out, raw, literals, commands, at, next.at, next.length);
        const code = offset(next.distance);
        distances.write(out, code);
        const bits = 1 + ((code - 16) >> 1);
        out.put((next.distance + 3) & (power(bits) - 1), bits);
        at = next.at + next.length;
    }
    if (at < raw.len()) {
        emit(out, raw, literals, commands, at, raw.len(), 2);
    }
}
