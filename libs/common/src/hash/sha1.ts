import { wrappingAdd } from "lang:arithmetic";
import { bigWord } from "./words";

function rotate(word: uint32, bits: uint32): uint32 {
    return (word << bits) | (word >> (32 - bits));
}

// RFC 3174 §6.2.
export function sha1(state: mut<uint32[8]>, data: Slice<uint8>): void {
    let words = new uint32[16]();
    for (let start: uint32 = 0; start < data.len(); start += 64) {
        let a = state[0];
        let b = state[1];
        let c = state[2];
        let d = state[3];
        let e = state[4];
        for (let i: uint32 = 0; i < 80; i += 1) {
            const index = i & 15;
            if (i < 16) {
                words[index] = bigWord(data, start + i * 4);
            } else {
                const word = words[(i - 3) & 15] ^ words[(i - 8) & 15] ^ words[(i - 14) & 15] ^ words[index];
                words[index] = rotate(word, 1);
            }
            let term: uint32 = 0;
            if (i < 20) {
                term = wrappingAdd((b & c) | (~b & d), 0x5a827999);
            } else if (i < 40) {
                term = wrappingAdd(b ^ c ^ d, 0x6ed9eba1);
            } else if (i < 60) {
                term = wrappingAdd((b & c) | (b & d) | (c & d), 0x8f1bbcdc);
            } else {
                term = wrappingAdd(b ^ c ^ d, 0xca62c1d6);
            }
            const next = wrappingAdd(wrappingAdd(wrappingAdd(rotate(a, 5), term), e), words[index]);
            e = d;
            d = c;
            c = rotate(b, 30);
            b = a;
            a = next;
        }
        state[0] = wrappingAdd(state[0], a);
        state[1] = wrappingAdd(state[1], b);
        state[2] = wrappingAdd(state[2], c);
        state[3] = wrappingAdd(state[3], d);
        state[4] = wrappingAdd(state[4], e);
    }
}
