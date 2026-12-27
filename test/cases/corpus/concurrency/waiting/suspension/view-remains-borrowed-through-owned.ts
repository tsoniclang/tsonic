class Cell { value: int32; constructor(value: int32) { this.value = value; } }
class View {
    n: borrow<int32,x>;
    constructor(x:int32) { this.n=x; }
}
async function pause():Task<int32> { return 2; }
async function read(x:Cell):Task<int32> {
    const v = new View(x.value);
    const y = await pause();
    return v.n + y;
}
export function main(): void {}