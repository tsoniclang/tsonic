interface Find<K, out V> {
    name(): string;
}
class Bad<A, B> implements Find<A, int32>, Find<B, string> {
    name(): string {
        return "bad";
    }
}
export function run(): int32 {
    return 0;
}
