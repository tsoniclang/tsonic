import { later } from "./turn";
async function size<T>(xs: owned<T[]>): Task<uint32> {
    const held = move(xs);
    await later();
    return held.len();
}
export async function run(): Task<uint32> {
    return await size<int32>([5]);
}
