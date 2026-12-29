import { sleep } from "./later.js";

async function part(count: uint32): Task<int32> {
    await sleep(count);
    const rows: int32[] = [1, 2, 3];
    return rows[count];
}

export async function main(): Task<void> {
    const row = await part(5);
    await sleep(uint32(row));
}
