type Twice<F extends typefn<0x1>, T> = F<F<T>>;
type Id<T> = T;
type Ok = Twice<Id, boolean>;
type Ok2 = Twice<Id, int32>;
export function run(flag: boolean, n: int32): int32 {
    let b: Ok = flag;
    let x: Ok2 = n;
    if (b) return x + 10;
    return x + 20;
}