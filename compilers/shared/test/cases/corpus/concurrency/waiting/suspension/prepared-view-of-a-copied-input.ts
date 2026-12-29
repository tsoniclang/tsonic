import { later } from "./turn";
class View {
    n: borrow<int32,x>;
    constructor(x:int32) { this.n=x; }
}
async function pause():Task<int32> { await later(); return 2; }
function read(v:View, n:int32):int32 { return v.n+n; }
async function f(x:int32):Task<int32> { return read(new View(x), await pause()); }
export async function run(): Task<int32> { return await f(5); }