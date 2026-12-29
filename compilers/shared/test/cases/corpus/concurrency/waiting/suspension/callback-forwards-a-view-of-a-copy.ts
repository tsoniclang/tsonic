import { later } from "./turn";
class View {
    n: borrow<int32,x>;
    constructor(x:int32) { this.n=x; }
}
async function pause():Task<int32> { await later(); return 2; }
async function f(cb:(v:owned<View>)=>View, x:int32):Task<int32> {
    const v = cb(new View(x));
    const y = await pause();
    return v.n + y;
}
function pass(v: owned<View>): View { return move(v); }
export async function run(): Task<int32> { return await f(pass, 5); }