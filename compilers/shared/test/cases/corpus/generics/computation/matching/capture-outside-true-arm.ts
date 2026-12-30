class Box<Item> {}
type Broken<X> = X extends Box<infer T> ? T : T;
export function run(): int32 {
    return 0;
}
