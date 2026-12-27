import { Box, pass, record, drain } from "./native.ts";
export function run(): int32 {
    const box = pass(new Box(() => { record(9); }));
    box.call();
    return drain();
}