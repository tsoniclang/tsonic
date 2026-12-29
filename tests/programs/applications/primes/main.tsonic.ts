import { print } from "./console.js";
import { first, prime } from "./divide.js";
import { line, total } from "./report.js";

const limit: int32 = 50;

// The first pair of a number and its double plus one that are both prime, above a start.
function pair(start: int32): int32 {
    for (let value = start; ; value += 1) {
        let other = value * 2 + 1;
        while (other > 0) {
            if (!prime(value)) {
                break;
            }
            if (prime(other)) {
                return value;
            }
            other = 0;
        }
    }
}

// Goes on with the next column from inside a branch.
function grid(size: int32): int32 {
    let seen = 0;
    for (let row = 0; row < size; row += 1) {
        for (let column = 0; column < size; column += 1) {
            if (column > row) {
                break;
            }
            if ((row + column) % 2 === 1) {
                continue;
            }
            seen += 1;
        }
    }
    return seen;
}

export function main(): void {
    let text = "";
    let count = 0;
    let sum: int64 = 0;
    for (let value = first; value < limit; value += 1) {
        if (!prime(value)) {
            continue;
        }
        text = line(text, value);
        count += 1;
        sum += int64(value);
    }
    print(text);
    total(count, sum);
    print(`pair ${pair(24)}, grid ${grid(6)}, ä€𝄞 ${count > 3 && sum !== 0}`);
}
