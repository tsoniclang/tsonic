import { wrappingMultiply } from "lang:arithmetic";
import { Copy } from "lang:capabilities";

export class Match implements Copy {
    readonly at: uint32;
    readonly length: uint32;
    readonly distance: uint32;

    constructor(at: uint32, length: uint32, distance: uint32) {
        this.at = at;
        this.length = length;
        this.distance = distance;
    }
}

function hash(bytes: Slice<uint8>, at: uint32, mask: uint32): uint32 {
    let word = uint32(bytes[at]) | (uint32(bytes[at + 1]) << 8);
    word |= (uint32(bytes[at + 2]) << 16) | (uint32(bytes[at + 3]) << 24);
    return (wrappingMultiply(word, 0x9e3779b1) >> 16) & mask;
}

export function findMatches(bytes: Slice<uint8>, depth: uint32, stride: uint32): Match[] {
    let result: Match[] = [];
    if (bytes.len() < 5) {
        return move(result);
    }
    let size: uint32 = 16;
    while (size < bytes.len() && size < 65536) {
        size <<= 1;
    }
    let heads: uint32[] = [];
    heads.resize(size, 0);
    let links: uint32[] = [];
    links.resize(bytes.len(), 0);
    let at: uint32 = 0;
    while (at + 4 <= bytes.len()) {
        const code = hash(bytes, at, size - 1);
        let next = heads[code];
        let length: uint32 = 3;
        let distance: uint32 = 0;
        let tries: uint32 = 0;
        while (next !== 0 && tries < depth) {
            const pos = next - 1;
            next = links[pos];
            tries += 1;
            if (bytes[pos + length] !== bytes[at + length]) {
                continue;
            }
            let n: uint32 = 0;
            while (at + n < bytes.len() && bytes[pos + n] === bytes[at + n]) {
                n += 1;
            }
            if (n > length) {
                length = n;
                distance = at - pos;
                if (at + n === bytes.len()) {
                    break;
                }
            }
        }
        if (distance !== 0) {
            result.push(new Match(at, length, distance));
        }
        const end = at + (distance === 0 ? stride : length);
        while (at < end && at + 4 <= bytes.len()) {
            const slot = hash(bytes, at, size - 1);
            links[at] = heads[slot];
            heads[slot] = at + 1;
            at += stride;
        }
        at = end;
    }
    return move(result);
}
