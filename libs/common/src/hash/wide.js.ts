import { wrappingAdd } from "lang:arithmetic";
// LLD-crypto section 6. RFC 6234 sections 5–6 with each word split between two uint32 values.
import { bigWord } from "./words";

// One half of a rotation by 1..31. For n > 32 swap the halves and subtract 32.
function right(top: uint32, bottom: uint32, n: uint32): uint32 {
    return (top >> n) | (bottom << (32 - n));
}

// The top bit carries when both addends set it, or when one sets it and the sum clears it.
function carry(x: uint32, y: uint32, sum: uint32): uint32 {
    return ((x & y) | ((x | y) & ~sum)) >> 31;
}

function extend(high: mut<uint32[16]>, low: mut<uint32[16]>, i: uint32): void {
    const at = i & 15;
    const x = (i - 15) & 15;
    const y = (i - 2) & 15;
    const prior = (i - 7) & 15;
    const xh = high[x];
    const xl = low[x];
    const yh = high[y];
    const yl = low[y];
    const s0h = right(xh, xl, 1) ^ right(xh, xl, 8) ^ (xh >> 7);
    const s0l = right(xl, xh, 1) ^ right(xl, xh, 8) ^ right(xl, xh, 7);
    const s1h = right(yh, yl, 19) ^ right(yl, yh, 29) ^ (yh >> 6);
    const s1l = right(yl, yh, 19) ^ right(yh, yl, 29) ^ right(yl, yh, 6);
    const bottom = (low[at] & 65535) + (s0l & 65535) + (low[prior] & 65535) + (s1l & 65535);
    const middle = (low[at] >> 16) + (s0l >> 16) + (low[prior] >> 16) + (s1l >> 16) + (bottom >> 16);
    low[at] = (middle << 16) | (bottom & 65535);
    const upper = wrappingAdd(wrappingAdd(wrappingAdd(s0h, high[prior]), s1h), middle >> 16);
    high[at] = wrappingAdd(high[at], upper);
}

function add(high: mut<uint32[8]>, low: mut<uint32[8]>, at: uint32, h: uint32, l: uint32): void {
    const before = low[at];
    const sum = wrappingAdd(before, l);
    low[at] = sum;
    high[at] = wrappingAdd(high[at], wrappingAdd(h, carry(before, l, sum)));
}

function rounds(
    high: mut<uint32[8]>,
    low: mut<uint32[8]>,
    wh: mut<uint32[16]>,
    wl: mut<uint32[16]>,
    table: uint32[160],
): void {
    let ah = high[0];
    let al = low[0];
    let bh = high[1];
    let bl = low[1];
    let ch = high[2];
    let cl = low[2];
    let dh = high[3];
    let dl = low[3];
    let eh = high[4];
    let el = low[4];
    let fh = high[5];
    let fl = low[5];
    let gh = high[6];
    let gl = low[6];
    let hh = high[7];
    let hl = low[7];
    for (let i: uint32 = 0; i < 80; i += 1) {
        if (i >= 16) {
            extend(wh, wl, i);
        }
        const s1h = right(eh, el, 14) ^ right(eh, el, 18) ^ right(el, eh, 9);
        const s1l = right(el, eh, 14) ^ right(el, eh, 18) ^ right(eh, el, 9);
        const chooseH = (eh & fh) ^ (~eh & gh);
        const chooseL = (el & fl) ^ (~el & gl);
        const kl = table[i * 2 + 1];
        const word = wl[i & 15];
        const bottom = (hl & 65535) + (s1l & 65535) + (chooseL & 65535) + (kl & 65535) + (word & 65535);
        const middle = (hl >> 16) + (s1l >> 16) + (chooseL >> 16) + (kl >> 16) + (word >> 16) + (bottom >> 16);
        const firstL = (middle << 16) | (bottom & 65535);
        const firstH = wrappingAdd(
            wrappingAdd(wrappingAdd(wrappingAdd(wrappingAdd(hh, s1h), chooseH), table[i * 2]), wh[i & 15]),
            middle >> 16,
        );
        const s0h = right(ah, al, 28) ^ right(al, ah, 2) ^ right(al, ah, 7);
        const s0l = right(al, ah, 28) ^ right(ah, al, 2) ^ right(ah, al, 7);
        const majorityH = (ah & bh) ^ (ah & ch) ^ (bh & ch);
        const majorityL = (al & bl) ^ (al & cl) ^ (bl & cl);
        const secondL = wrappingAdd(s0l, majorityL);
        const secondH = wrappingAdd(wrappingAdd(s0h, majorityH), carry(s0l, majorityL, secondL));
        hh = gh;
        hl = gl;
        gh = fh;
        gl = fl;
        fh = eh;
        fl = el;
        el = wrappingAdd(dl, firstL);
        eh = wrappingAdd(wrappingAdd(dh, firstH), carry(dl, firstL, el));
        dh = ch;
        dl = cl;
        ch = bh;
        cl = bl;
        bh = ah;
        bl = al;
        al = wrappingAdd(firstL, secondL);
        ah = wrappingAdd(wrappingAdd(firstH, secondH), carry(firstL, secondL, al));
    }
    add(high, low, 0, ah, al);
    add(high, low, 1, bh, bl);
    add(high, low, 2, ch, cl);
    add(high, low, 3, dh, dl);
    add(high, low, 4, eh, el);
    add(high, low, 5, fh, fl);
    add(high, low, 6, gh, gl);
    add(high, low, 7, hh, hl);
}

export function largeBlocks(state: mut<uint64[8]>, bytes: Slice<uint8>, constants: Slice<uint64>): void {
    let high = new uint32[8]();
    let low = new uint32[8]();
    let table = new uint32[160]();
    let wh = new uint32[16]();
    let wl = new uint32[16]();
    for (let i: uint32 = 0; i < 8; i += 1) {
        high[i] = uint32(state[i] >> 32);
        low[i] = uint32(state[i] & 0xffffffff);
    }
    for (let i: uint32 = 0; i < 80; i += 1) {
        table[2 * i] = uint32(constants[i] >> 32);
        table[2 * i + 1] = uint32(constants[i] & 0xffffffff);
    }
    for (let start: uint32 = 0; start < bytes.len(); start += 128) {
        for (let i: uint32 = 0; i < 16; i += 1) {
            const at = start + i * 8;
            wh[i] = bigWord(bytes, at);
            wl[i] = bigWord(bytes, at + 4);
        }
        rounds(high, low, wh, wl, table);
    }
    for (let i: uint32 = 0; i < 8; i += 1) {
        state[i] = (uint64(high[i]) << 32) | uint64(low[i]);
    }
}
