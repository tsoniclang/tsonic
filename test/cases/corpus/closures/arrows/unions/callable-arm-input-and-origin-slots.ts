type Update = (x: mut<int32>) => void;
type Right = (a: int32, b: int32) => borrow<int32, b>;
export function run(a: int32, b: int32): int32 {
    let n: int32 = a;
    const update: Update | ((x: int32) => void) = (value: mut<int32>) => { value = 1; };
    const pick: ((a: int32, b: int32) => borrow<int32, a>) | Right = (a, b): borrow<int32, b> => b;
    if (is<Update>(update)) update(n);
    if (is<Right>(pick)) return pick(b, n);
    return 0;
}