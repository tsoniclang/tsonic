import { hrtime } from "node:process";

function exact(value) {
    return (
        typeof value === "number" &&
        Number.isInteger(value) &&
        !Object.is(value, -0) &&
        value >= -2147483648 &&
        value <= 2147483647
    );
}

const inputs = [3.0, 3.5];
let state = 0;
let total = 0;
const begin = hrtime.bigint();
for (let i = 0; i < 65536; i++) {
    state = (state * 25173 + 13849) & 65535;
    const index = state >>> 15;
    if (exact(inputs[index])) {
        total++;
    }
}
const elapsed = hrtime.bigint() - begin;
if (total !== 32768) {
    throw new Error("Wrong total");
}
console.log(`${elapsed} ${total}`);
