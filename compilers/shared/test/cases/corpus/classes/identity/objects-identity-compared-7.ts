@reference class B<T> {}
export function f(x: B<string>, y: B<int32>): boolean { return x === y; }
export function main(): void {}