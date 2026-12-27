class Fixed implements ImplicitlyCopyable { readonly n: int32; constructor(n: int32) { this.n = n; } }
class Open implements ImplicitlyCopyable { n: int32; constructor(n: int32) { this.n = n; } }
export class Box<T extends ImplicitlyCopyable> implements ImplicitlyCopyable { readonly v: T; constructor(v: T) { this.v = v; } }
export class Cell<T extends ImplicitlyCopyable> implements ImplicitlyCopyable { v: T; constructor(v: T) { this.v = v; } }
function two<T extends ImplicitlyCopyable>(v: T): T[2] { return [v, v]; }
export function fixed(v: Box<Fixed>): Box<Fixed>[2] { return two(v); }
export function open(v: Box<Open>): Box<Open>[2] { return two(v); }
export function cell(v: Cell<Fixed>): Cell<Fixed>[2] { return two(v); }
export function run(): int32[] {
    const a = fixed(new Box<Fixed>(new Fixed(1)));
    let b = open(new Box<Open>(new Open(1)));
    let first = b[0].v; first.n = 5;
    let c = cell(new Cell<Fixed>(new Fixed(1)));
    c[0].v = new Fixed(5);
    return [a[0].v.n, a[1].v.n, first.n, b[1].v.n, c[0].v.n, c[1].v.n];
}