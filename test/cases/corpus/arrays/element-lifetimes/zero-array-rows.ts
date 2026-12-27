export function ints(): string { let a = new int32[2][3](); a[0][1] = 5; return `${a[0][0]}${a[0][1]}${a[1][0]}${a[1][1]}${a[1][2]}`; }
export function bytes(): string { let a = new uint8[3][2](); a[2][1] = 255; a[2][1] += 1; a[1][0] = 7; return `${a[0][0]}${a[1][0]}${a[2][0]}${a[2][1]}`; }
export function longs(): int64 { let a = new int64[2][2](); a[1][1] = 9007199254740993; return a[0][1] + a[1][1]; }
export function deep(): string { let a = new float64[2][2][2](); a[1][0][1] = 0.5; a[0][0][1] = 2; return `${a[0][0][1]} ${a[0][1][1]} ${a[1][0][1]} ${a[1][1][1]}`; }
export function truths(): string { let a = new boolean[2][2](); a[0][0] = true; return `${a[0][0]} ${a[0][1]} ${a[1][0]}`; }
export function replaced(): string { let a = new int32[2][2](); a[0] = [1, 2]; a[1][0] = 3; return `${a[0][0]}${a[0][1]}${a[1][0]}${a[1][1]}`; }
export function empty(): int32 { const a = new int32[2][0](); let n: int32 = 0; for (const row of a) { n += 1; for (const item of row) n += 10; } return n; }