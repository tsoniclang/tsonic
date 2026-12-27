function f<T>(x: T): boolean { return has<{ v: int32 }>(x); }
function g<T>(x: T, n: int32): boolean { return n > 1 && has<{ v: int32 }>(x); }
export function run(): string { return `${f(1)} ${f({ v: 1 })} ${g(1, 2)} ${g({ v: 1 }, 2)} ${g({ v: 1 }, 1)}`; }