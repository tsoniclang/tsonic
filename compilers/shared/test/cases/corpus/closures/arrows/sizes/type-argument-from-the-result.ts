const size: uint32 = 4;
function made<T>(f: (n: uint8) => T): T { return f(3); }
export function run(): uint8 { return made((n): uint8[size] => [1, 2, 3, n])[3]; }