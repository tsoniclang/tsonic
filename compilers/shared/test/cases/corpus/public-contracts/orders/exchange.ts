import { init, load, compareExchange } from "lang:atomic";
import { comptime } from "lang:comptime";

export function run(expected: uint32): uint32 {
    const word = init<uint32>(3);
    const old = compareExchange<uint32, 4, 1>(word, expected, 8);
    return old * 10 + load<uint32, 1>(word);
}
