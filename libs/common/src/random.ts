import { wrappingAdd, wrappingMultiply } from "lang:arithmetic";
import { Mutex } from "./mutex";
import { executor, slot } from "./threads";
import { open } from "platform:fs";
import { close, waitReady } from "platform:io";
import { read } from "./io";

export function fillRandom(bytes: mut<Slice<uint8>>): void {
    if (bytes.len() === 0) {
        return;
    }
    const port = open("/dev/random", 1, 0);
    try {
        let offset: uint32 = 0;
        while (offset < bytes.len()) {
            const left = bytes.len() - offset;
            const count = left > 65536 ? 65536 : left;
            const part = read(port, bytes.slice(offset, offset + count), null);
            if (part === null) {
                waitReady([port], [false], -1);
                continue;
            }
            if (part === 0) {
                throw new Error("Incomplete system random read");
            }
            offset += part;
        }
    } finally {
        close(port);
    }
}

class Samples {
    readonly state: Mutex<uint64>;

    constructor(seed: uint64) {
        this.state = new Mutex<uint64>(seed);
    }

    next(): uint64 {
        let guard = this.state.lock();
        const next = wrappingAdd(guard.value, 0x9e37_79b9_7f4a_7c15);
        guard.value = next;
        return next;
    }
}

function create(): Samples {
    let bytes: uint8[8] = [0, 0, 0, 0, 0, 0, 0, 0];
    fillRandom(bytes);
    let seed: uint64 = 0;
    for (const byte of bytes) {
        seed = (seed << 8) | uint64(byte);
    }
    return new Samples(seed);
}

// SplitMix64 for Math.random only. Unpredictable bytes come from fillRandom.
export function sample(): float64 {
    const samples = slot<Samples>(executor, create);
    let word = samples.value.next();
    word = wrappingMultiply(word ^ (word >> 30), 0xbf58_476d_1ce4_e5b9);
    word = wrappingMultiply(word ^ (word >> 27), 0x94d0_49bb_1331_11eb);
    word ^= word >> 31;
    return float64(word >> 11) / 9007199254740992.0;
}
