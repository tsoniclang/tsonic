import { wrappingAdd } from "lang:arithmetic";
type Word = uint32 | uint64;

function rotate<T extends Word>(x: T, n: uint32, width: uint32): T {
    return (x >> n) | (x << (width - n));
}

// RFC 6234 sections 5 and 6. Each word has the width of the selected digest.
export function compress<T extends Word>(state: mut<T[8]>, words: mut<T[16]>, constants: Slice<T>): void {
    const small = constants.len() === 64;
    const width: uint32 = small ? 32 : 64;
    let a = state[0];
    let b = state[1];
    let c = state[2];
    let d = state[3];
    let e = state[4];
    let f = state[5];
    let g = state[6];
    let h = state[7];
    for (let i: uint32 = 0; i < constants.len(); i += 1) {
        const index = i & 15;
        if (i >= 16) {
            const x = words[(i - 15) & 15];
            const y = words[(i - 2) & 15];
            const s0 =
                rotate(x, uint32(small ? 7 : 1), width) ^
                rotate(x, uint32(small ? 18 : 8), width) ^
                (x >> (small ? 3 : 7));
            const s1 =
                rotate(y, uint32(small ? 17 : 19), width) ^
                rotate(y, uint32(small ? 19 : 61), width) ^
                (y >> (small ? 10 : 6));
            const prior = words[(i - 7) & 15];
            words[index] = wrappingAdd(words[index], wrappingAdd(wrappingAdd(s0, prior), s1));
        }
        const sum1 =
            rotate(e, uint32(small ? 6 : 14), width) ^
            rotate(e, uint32(small ? 11 : 18), width) ^
            rotate(e, uint32(small ? 25 : 41), width);
        const sum0 =
            rotate(a, uint32(small ? 2 : 28), width) ^
            rotate(a, uint32(small ? 13 : 34), width) ^
            rotate(a, uint32(small ? 22 : 39), width);
        const choose = (e & f) ^ (~e & g);
        const majority = (a & b) ^ (a & c) ^ (b & c);
        const first = wrappingAdd(wrappingAdd(wrappingAdd(wrappingAdd(h, sum1), choose), constants[i]), words[index]);
        const second = wrappingAdd(sum0, majority);
        h = g;
        g = f;
        f = e;
        e = wrappingAdd(d, first);
        d = c;
        c = b;
        b = a;
        a = wrappingAdd(first, second);
    }
    state[0] = wrappingAdd(state[0], a);
    state[1] = wrappingAdd(state[1], b);
    state[2] = wrappingAdd(state[2], c);
    state[3] = wrappingAdd(state[3], d);
    state[4] = wrappingAdd(state[4], e);
    state[5] = wrappingAdd(state[5], f);
    state[6] = wrappingAdd(state[6], g);
    state[7] = wrappingAdd(state[7], h);
}
