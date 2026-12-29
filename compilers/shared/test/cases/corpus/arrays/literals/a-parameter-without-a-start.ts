function make<T>(): T[2] { return new T[2](); }
export function run(): void { make<int32>(); }