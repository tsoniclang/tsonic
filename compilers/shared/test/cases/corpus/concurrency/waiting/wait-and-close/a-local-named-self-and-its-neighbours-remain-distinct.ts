import { later } from "./turn";
async function read(): Task<uint8[] | null> {
    const self: uint8[] = [2, 3];
    const self_1: uint8[] = [5];
    await later();
    return [self[0], self_1[0], self[1]];
}
export async function run(): Task<int32> {
    const row = await read();
    if (row === null) return 0;
    return int32(row[0]) * 100 + int32(row[1]) * 10 + int32(row[2]);
}