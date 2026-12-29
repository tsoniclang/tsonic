class Cell { value: int32; constructor(value: int32) { this.value = value; } }
async function pause():Task<int32> { return 2; }
async function f(x:Cell):Task<int32> {
    const cb = ():int32 => x.value;
    const y = await pause();
    return cb()+y;
}
export function main(): void {}