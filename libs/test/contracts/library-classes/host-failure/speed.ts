import { hrtime, stdout } from "node:process";
import { hostFailure } from "common:host-failure";

export function main(): void {
    const errors: Error[2] = [new Error("open"), new Error("closed")];
    let state: uint32 = 0;
    let total: uint32 = 0;
    const begin = hrtime();
    for (let i: uint32 = 0; i < 65536; i += 1) {
        state = (state * 25173 + 13849) & 65535;
        const index = state >> 15;
        if (hostFailure(errors[index]) === null) {
            total += 1;
        }
    }
    const elapsed = hrtime() - begin;
    if (total !== 65536) {
        throw new Error("Wrong total");
    }
    stdout().write(`${elapsed} ${total}\n`);
}
