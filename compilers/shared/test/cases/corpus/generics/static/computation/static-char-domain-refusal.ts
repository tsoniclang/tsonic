import { comptime } from "lang:comptime";
class Letter<Ch extends comptime<char>> {}
type Broken = Letter<"ab">;
export function run(): int32 {
    return 0;
}
