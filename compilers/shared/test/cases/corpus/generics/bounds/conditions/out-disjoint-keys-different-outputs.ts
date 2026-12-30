interface Find<K, out V> {
    name(): string;
}
class Both implements Find<int32, string>, Find<string, int32> {
    name(): string {
        return "ok";
    }
}
type Found<S, K> = S extends Find<K, infer V> ? V : never;
export function run(): int32 {
    const value: Found<Both, string> = 8;
    const name: Found<Both, int32> = "ok";
    return name === "ok" ? value : 0;
}
