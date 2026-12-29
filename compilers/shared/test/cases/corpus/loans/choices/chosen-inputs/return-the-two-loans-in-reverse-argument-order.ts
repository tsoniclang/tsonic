class Both {
    read: borrow<int32, a>;
    write: mut<int32, b>;
    constructor(a: int32, b: mut<int32>) { this.read = a; this.write = b; }
}
function join(place: mut<int32>, value: int32): origins<Both, { read: value; write: place }> { return new Both(value, place); }
function add(n: mut<int32>, v: int32): void { n += v; }
export function run(n: int32): int32 {
    let place: int32 = 3;
    { let both = join(place, n); const extra = both.read.clone(); add(both.write, extra); }
    return place;
}