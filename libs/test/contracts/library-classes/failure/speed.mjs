import { hrtime } from "node:process";

const errors = [new Error("open"), new Error("closed")];
let state = 0;
let total = 0;
const begin = hrtime.bigint();
for (let i = 0; i < 65536; i++) {
    state = (state * 25173 + 13849) & 65535;
    const index = state >>> 15;
    if (errors[index].message === "open") {
        total++;
    }
}
const elapsed = hrtime.bigint() - begin;
if (total !== 32768) {
    throw new Error("Wrong total");
}
console.log(`${elapsed} ${total}`);
