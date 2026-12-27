function chooseAnd(x: int32 | null, y: int32 | null): int32 { if (x !== null && !(y !== null)) return x; return 0; }
function chooseOr(x: int32 | null, y: int32 | null): int32 { if (x !== null || !(y !== null)) return 0; return y; }
export function run(xPresent: boolean, yPresent: boolean): int32 {
let x: int32 | null = null;
if (xPresent) { x = 10; }
let y: int32 | null = null;
if (yPresent) { y = 20; }
return chooseAnd(x, y) + chooseOr(x, y);
}