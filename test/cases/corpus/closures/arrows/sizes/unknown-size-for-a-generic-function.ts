function apply<T>(f: (x: T) => uint8, value: T): uint8 { return f(value); }
export function run(n: uint32): uint8 { const xs: uint8[4] = [1, 2, 3, 4]; return apply((x: uint8[n]) => x[3], xs); }