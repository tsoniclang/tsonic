interface Find<K, out V> {
    name(): string;
}
class Good<A, B> implements Find<A, int32>, Find<B, int32> {
    name(): string {
        return "ok";
    }
}
type Found<S, K> = S extends Find<K, infer V> ? V : never;
export function run(): int32 {
    const value: Found<Good<int32, int32>, int32> = 6;
    return value;
}
