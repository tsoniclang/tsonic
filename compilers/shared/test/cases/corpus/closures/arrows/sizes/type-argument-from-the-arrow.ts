const size: uint32 = 4;
function apply<T>(f: (x: T) => uint8, value: T): uint8 { return f(value); }
export function run(): uint8 { const xs: uint8[4] = [1, 2, 3, 4]; return apply((x: uint8[size]) => x[3], xs); }