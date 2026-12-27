import { later } from "./turn";
class View {
    n: borrow<int32,x>;
    constructor(x:int32) { this.n=x; }
}
async function pause():Task<int32> { await later(); return 2; }
async function read(x:int32):Task<int32> {
    const v = new View(x);
    const y = await pause();
    return v.n + y;
}
export async function run(): Task<int32> { return await read(5); }