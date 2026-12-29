import { init, load, compareExchange } from "lang:atomic";
import { comptime } from "lang:comptime";

export function run(): uint32 {
    const word = init<uint32>(3);
    return compareExchange<uint32, 4, 2>(word, 3, 8);
}
