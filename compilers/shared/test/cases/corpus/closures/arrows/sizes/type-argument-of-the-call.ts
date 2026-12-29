const size: uint32 = 4;
function first<T>(value: T, f: (x: T) => uint8): uint8 { return f(value); }
export function run(): uint8 { return first<uint8[4]>([1, 2, 3, 4], (x: uint8[size]) => x[3]); }