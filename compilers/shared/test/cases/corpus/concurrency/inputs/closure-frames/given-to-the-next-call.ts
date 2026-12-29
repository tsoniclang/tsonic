import { later } from "./turn";
async function read(g: owned<() => int32>): Task<int32> { await later(); return g(); }
export async function run(n: owned<int32>): Task<int32> {
    const g = move((): int32 => n);
    return await read(move(g));
}