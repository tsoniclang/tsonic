function next(xs: int32[]): int32 { return xs[0] + 1; }
export function run(): string {
    let xs: int32[] = [1];
    xs = [...xs, next(xs)];
    let out = "";
    for (const n of xs) out = out + (out === "" ? "" : ", ") + `${n}`;
    return out;
}