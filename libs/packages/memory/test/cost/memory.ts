import { unsafe } from "lang:unsafe";
import { unfilled, unfilledArray } from "@tsonic/memory";
import { hrtime, stdout } from "node:process";

function sum(values: Slice<uint8>): uint32 {
    let total: uint32 = 0;
    for (let i: uint32 = 0; i < values.len(); i += 1) {
        total += uint32(values[i]);
    }
    return total;
}

function words(zeroed: boolean): uint32[] {
    if (!zeroed) {
        return unsafe(() => unfilled<uint32>(4096));
    }
    let values: uint32[] = [];
    values.resize(4096, 0);
    return move(values);
}

export async function bench(name: string): Task<void> {
    let total: uint32 = 0;
    const start = hrtime();
    if (name === "unfilled") {
        for (let i: uint32 = 0; i < 512; i += 1) {
            let values = unsafe(() => unfilled<uint8>(4096));
            for (let j: uint32 = 0; j < 4096; j += 1) {
                values[j] = uint8((j + i) % 256);
            }
            total += sum(values);
        }
    } else if (name === "fixed") {
        for (let i: uint32 = 0; i < 512; i += 1) {
            let values = unsafe(() => unfilledArray<uint8, 4096>());
            for (let j: uint32 = 0; j < 4096; j += 1) {
                values[j] = uint8((j + i) % 256);
            }
            total += sum(values);
        }
    } else if (name === "words" || name === "zeroed") {
        const zeroed = name === "zeroed";
        for (let i: uint32 = 0; i < 256; i += 1) {
            let values = words(zeroed);
            for (let j: uint32 = 0; j < 4096; j += 1) {
                values[j] = j + i;
            }
            for (let j: uint32 = 0; j < 4096; j += 1) {
                total += values[j];
            }
        }
    } else {
        throw new Error("Unknown storage case");
    }
    stdout().write(`${hrtime() - start} ${total}\n`);
}
