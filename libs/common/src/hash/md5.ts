import { wrappingAdd } from "lang:arithmetic";
import { littleWord } from "./words";

// RFC 1321 §3.4. The schedule is independent of the input words.
export function md5(state: mut<uint32[8]>, data: Slice<uint8>): void {
    const shifts: uint32[16] = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
    const constants: uint32[64] = [
        0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501, 0x698098d8,
        0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821, 0xf61e2562, 0xc040b340,
        0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8, 0x21e1cde6, 0xc33707d6, 0xf4d50d87,
        0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a, 0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c,
        0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70, 0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039,
        0xe6db99e5, 0x1fa27cf8, 0xc4ac5665, 0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92,
        0xffeff47d, 0x85845dd1, 0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb,
        0xeb86d391,
    ];
    let words = new uint32[16]();
    for (let start: uint32 = 0; start < data.len(); start += 64) {
        for (let i: uint32 = 0; i < 16; i += 1) {
            words[i] = littleWord(data, start + i * 4);
        }
        let a = state[0];
        let b = state[1];
        let c = state[2];
        let d = state[3];
        for (let i: uint32 = 0; i < 64; i += 1) {
            let term: uint32 = 0;
            let index = i;
            if (i < 16) {
                term = (b & c) | (~b & d);
            } else if (i < 32) {
                term = (b & d) | (c & ~d);
                index = (5 * i + 1) & 15;
            } else if (i < 48) {
                term = b ^ c ^ d;
                index = (3 * i + 5) & 15;
            } else {
                term = c ^ (b | ~d);
                index = (7 * i) & 15;
            }
            const n = shifts[((i >> 4) << 2) | (i & 3)];
            const value = wrappingAdd(wrappingAdd(wrappingAdd(a, term), constants[i]), words[index]);
            const next = wrappingAdd(b, (value << n) | (value >> (32 - n)));
            a = d;
            d = c;
            c = b;
            b = next;
        }
        state[0] = wrappingAdd(state[0], a);
        state[1] = wrappingAdd(state[1], b);
        state[2] = wrappingAdd(state[2], c);
        state[3] = wrappingAdd(state[3], d);
    }
}
