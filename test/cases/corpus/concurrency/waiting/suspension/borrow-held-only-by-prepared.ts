class Cell { value: int32; constructor(value: int32) { this.value = value; } }
class View {
    n: borrow<int32,x>;
    constructor(x:int32) { this.n=x; }
}
async function pause():Task<int32> { return 2; }
function read(v:View, n:int32):int32 { return v.n+n; }
async function f(x:Cell):Task<int32> { return read(new View(x.value), await pause()); }
export function main(): void {}