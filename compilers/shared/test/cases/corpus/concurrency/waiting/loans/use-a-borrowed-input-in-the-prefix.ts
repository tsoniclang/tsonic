import { later } from "./turn";
class Pair { x: int32; y: int32; constructor(x: int32) { this.x = x; this.y = x + 1; } }
async function read(p: Pair): Task<int32> {
    const saved = p.x + p.y;
    await later();
    return saved;
}
export async function run(): Task<int32> {
    let p = new Pair(3);
    const result = read(p);
    p.x = 9;
    return (await move(result)) * 10 + p.x;
}