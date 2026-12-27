class Stereo implements ImplicitlyCopyable {
    left: borrow<int32, first>;
    right: borrow<int32, second>;
    constructor(first: int32, second: int32) { this.left = first; this.right = second; }
}
function take<T extends ImplicitlyCopyable>(items: owned<T[]>, fallback: T): origins<T, items | fallback> {
    const [first = fallback, ...rest] = move(items);
    if (rest.count === 0) return first;
    return rest[0];
}
export function run(a: int32, b: int32): int32 {
    const v = new Stereo(a, b);
    const w = new Stereo(b, a);
    const empty = take<Stereo>([], v);
    const one = take<Stereo>([w], v);
    const two = take<Stereo>([w, v], w);
    return empty.left * 100 + one.left * 10 + two.left;
}