import { comptime } from "lang:comptime";
class Unit<Text extends comptime<string>> {}
type Broken = Unit<2>;
export function run(): int32 {
    return 0;
}
