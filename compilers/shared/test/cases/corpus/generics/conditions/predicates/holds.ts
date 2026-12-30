import { condition } from "lang:comptime";
import { Copy } from "lang:capabilities";
type Holds<T, P extends condition> = T extends P ? boolean : never;
export function run(): int32 {
    const ok: Holds<int32, Copy> = true;
    return ok ? 1 : 0;
}
