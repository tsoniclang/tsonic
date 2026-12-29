import { hrtime } from "node:process";

export function bench(name) {
    if (name === "words" || name === "zeroed") {
        return words(name === "zeroed");
    }
    if (name !== "unfilled" && name !== "fixed") {
        throw new Error("Unknown storage case");
    }
    let total = 0;
    const start = hrtime.bigint();
    for (let seed = 0; seed < 512; seed++) {
        const values = new Uint8Array(4096);
        for (let i = 0; i < values.length; i++) {
            values[i] = (i + seed) % 256;
        }
        for (let i = 0; i < values.length; i++) {
            total += values[i];
        }
    }
    return [hrtime.bigint() - start, total];
}

function words(zeroed) {
    let total = 0;
    const start = hrtime.bigint();
    for (let seed = 0; seed < 256; seed++) {
        const values = new Array(4096);
        if (zeroed) {
            values.fill(0);
        }
        for (let i = 0; i < values.length; i++) {
            values[i] = i + seed;
        }
        for (let i = 0; i < values.length; i++) {
            total += values[i];
        }
    }
    return [hrtime.bigint() - start, total];
}
