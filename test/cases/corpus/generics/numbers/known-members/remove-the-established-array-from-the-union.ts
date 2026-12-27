function read<T, U extends ImplicitlyCopyable>(x: T, y: T | U[]): origins<U, y> {
    if (is<U[]>(y)) return y[0];
    throw new Error("other array");
}
function apply(x: int32[], y: int32[] | string[]): string { return read(x, y); }
export function run(flag: boolean): string {
    const x: int32[] = [5];
    const texts: string[] = ["text"];
    if (flag) return apply(x, texts);
    return apply(x, x);
}