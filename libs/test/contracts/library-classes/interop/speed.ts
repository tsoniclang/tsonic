import { hrtime, stdout } from "node:process";
import { Unknown } from "common:interop";

export function main(): void {
    const inputs: Unknown[2] = [Unknown.from(float64(3.0)), Unknown.from(float64(3.5))];
    let state: uint32 = 0;
    let total: uint32 = 0;
    const begin = hrtime();
    for (let i: uint32 = 0; i < 65536; i += 1) {
        state = (state * 25173 + 13849) & 65535;
        const index = state >> 15;
        if (inputs[index].asNumber<int32>() !== null) {
            total += 1;
        }
    }
    const elapsed = hrtime() - begin;
    if (total !== 32768) {
        throw new Error("Wrong total");
    }
    stdout().write(`${elapsed} ${total}\n`);
}
