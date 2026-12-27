export function run(): int32 {
    let x = 3;
    let p: mut<int32> = x ?? x;
    p = 8;
    return x;
}