class Box<Item> {}
type Deep<X> = X extends Box<infer T> ? Deep<T> : X;
export function run(): int32 {
    const x: Deep<Box<Box<int32>>> = 5;
    return x;
}
