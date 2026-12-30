interface Ordered {
    rank(): int32;
}
class Bad<T, U extends Ordered = T> {}

export function run(): int32 {
    return 7;
}
