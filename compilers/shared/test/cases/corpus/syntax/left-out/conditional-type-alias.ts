type A<T> = T extends string ? int32 : string;
type Num = A<string>;

function readNum(x: Num): int32 {
    return x + 1;
}

export function run(): int32 {
    let n: Num = 4;
    return readNum(n) + 2;
}
