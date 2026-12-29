export function run(left: boolean, right: boolean): int32 {
    let x: int32 | null = null;
    let y: int32 | null = null;
    if (left) x = 10;
    if (right) y = 20;
    if (x !== null || y === null) return 1;
    return y;
}