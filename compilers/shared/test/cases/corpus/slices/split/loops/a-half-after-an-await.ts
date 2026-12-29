import { later } from "./turn";
async function wait(): Task<void> { await later(); }
export async function run(): Task<int32> { const xs: int32[] = [1, 2]; const [low, high] = xs.split(1); await wait(); return high[0]; }