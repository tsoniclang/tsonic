import { type Runs, first } from "./native.ts";
class One implements Runs { run(): int32 { return 3; } }
export function run(): int32 {
    const value: Runs = new One();
    return first(value.run(), value);
}