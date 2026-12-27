type Lift<H extends typefn<1>, T> = Twice<H, T>;
type Twice<F extends typefn<1>, T> = F<F<T>>;
type Link<T> = (slot: mut<T>) => T;
type Nested = Lift<Link, uint32>;
function add(slot: mut<uint32>): uint32 { slot += 1; return slot; }
function double(slot: mut<uint32>): uint32 { slot *= 2; return slot; }
function swap(slot: mut<Link<uint32>>): Link<uint32> { slot = double; return add; }
export function run(): uint32 {
    const replace: Nested = swap;
    let f: Link<uint32> = add;
    let n: uint32 = 3;
    const g = replace(f);
    const a = g(n);
    return a * 10 + f(n);
}