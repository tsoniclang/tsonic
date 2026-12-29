export function run(): int32 {
    let s: int32 = 3;
    const outer = move((): int32 => {
        let inner = move((): int32 => { s += 1; return s; });
        return inner() * 10 + inner();
    });
    return outer() * 1000 + outer() * 10 + s;
}
