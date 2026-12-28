import { encodeBytes } from "../text/base64";

function rotate(word: uint32, bits: uint32): uint32 {
    return (word << bits) | (word >> (32 - bits));
}

function padded(data: Slice<uint8>, at: uint64, end: uint64): uint32 {
    const length = uint64(data.count);
    if (at < length) return uint32(data[uint32(at)]);
    if (at === length) return 128;
    if (at < end - 8) return 0;
    const shift = uint32(end - 1 - at) * 8;
    return uint32(((length * 8) >> shift) & 255);
}

function append(bytes: mut<uint8[]>, word: uint32): void {
    bytes.add(uint8(word >> 24));
    bytes.add(uint8((word >> 16) & 255));
    bytes.add(uint8((word >> 8) & 255));
    bytes.add(uint8(word & 255));
}

// RFC 3174 section 6.2. Used only for the RFC 6455 opening response.
function digest(data: Slice<uint8>): uint8[] {
    let h0: uint32 = 0x67452301;
    let h1: uint32 = 0xefcdab89;
    let h2: uint32 = 0x98badcfe;
    let h3: uint32 = 0x10325476;
    let h4: uint32 = 0xc3d2e1f0;
    let words: uint32[16] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const end = ((uint64(data.count) + 72) >> 6) << 6;
    for (let at: uint64 = 0; at < end; at += 64) {
        let a = h0;
        let b = h1;
        let c = h2;
        let d = h3;
        let e = h4;
        for (let i: uint32 = 0; i < 80; i += 1) {
            const index = i & 15;
            if (i < 16) {
                const pos = at + uint64(i * 4);
                words[index] = (padded(data, pos, end) << 24) | (padded(data, pos + 1, end) << 16)
                    | (padded(data, pos + 2, end) << 8) | padded(data, pos + 3, end);
            } else {
                const word = words[(i - 3) & 15] ^ words[(i - 8) & 15] ^ words[(i - 14) & 15] ^ words[index];
                words[index] = rotate(word, 1);
            }
            let term: uint32 = 0;
            if (i < 20) term = ((b & c) | (~b & d)) + 0x5a827999;
            else if (i < 40) term = (b ^ c ^ d) + 0x6ed9eba1;
            else if (i < 60) term = ((b & c) | (b & d) | (c & d)) + 0x8f1bbcdc;
            else term = (b ^ c ^ d) + 0xca62c1d6;
            const next = rotate(a, 5) + term + e + words[index];
            e = d;
            d = c;
            c = rotate(b, 30);
            b = a;
            a = next;
        }
        h0 += a;
        h1 += b;
        h2 += c;
        h3 += d;
        h4 += e;
    }
    let result: uint8[] = [];
    result.reserve(20);
    append(result, h0);
    append(result, h1);
    append(result, h2);
    append(result, h3);
    append(result, h4);
    return move(result);
}

export function webSocketAccept(key: string): string {
    const challenge = key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    return encodeBytes(digest(challenge.toBytes()), false);
}
