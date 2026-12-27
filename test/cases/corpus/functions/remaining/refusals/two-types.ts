function f<T>(...v: Slice<T>): void {}
export function run(): void { f("a", true); }