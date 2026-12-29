const BIG: boolean = true;
function takes(n: uint8): uint8 { return n; }
export function run(): uint8 {
    const n = BIG ? 2 : 5;
    const a = new int32[n]();
    return takes(n);
}