import { count as side, tile } from "./other";
export function size(): uint32 {
    const bytes: uint8[side][tile.width] = new uint8[tile.width][side]();
    return bytes.slice(0).count * bytes[0].slice(0).count;
}
export function both(x: int32): int32 { return side + x + tile.width; }