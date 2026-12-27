import { Box, pass, record, drain } from "./native.ts";
export function run(): int32 {
    const x = pass(new Box((n) => { record(n); }));
    x.call(11);
    return drain();
}