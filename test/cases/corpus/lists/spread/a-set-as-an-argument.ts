function f<T>(a: Slice<T>): void {}
export function run(a: Set<int32>): void { f([...a]); }