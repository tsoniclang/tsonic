import * as dims from "./other";
export function size(): uint32 {
    const bytes: uint8[dims.count][dims.tile.width] = new uint8[dims.tile.width][dims.count]();
    return bytes.slice(0).count * bytes[0].slice(0).count;
}
export function both(x: int32): int32 { return dims.count + x + dims.tile.width; }