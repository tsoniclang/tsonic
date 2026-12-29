import { hrtime, stdout } from "node:process";

export function main(): void {
    const pattern = /^ab$/;
    const inputs: string[2] = ["ab", "ax"];
    let hits: uint32 = 0;
    const begin = hrtime();
    for (let i: uint32 = 0; i < 1000; i += 1) {
        if (pattern.test(inputs[i & 1])) {
            hits += 1;
        }
    }
    const elapsed = hrtime() - begin;
    if (hits !== 500) {
        throw new Error("Wrong literal result");
    }
    stdout().write(`${elapsed} ${hits}\n`);
}
