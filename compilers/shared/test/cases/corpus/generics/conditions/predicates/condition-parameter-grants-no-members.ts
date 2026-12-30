import { condition } from "lang:comptime";

interface Drawable {
    draw(): int32;
}
function paint<P extends condition, T extends P>(item: T): int32 {
    return item.draw();
}
export function run(): int32 {
    return 0;
}
