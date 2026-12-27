import { later } from "./turn";
class Box {
    g: () => int32;
    constructor(g: owned<() => int32>) { this.g = move(g); }
}
export async function run(n: owned<int32>): Task<int32> {
    const box = new Box(move((): int32 => n));
    await later();
    return box.g();
}