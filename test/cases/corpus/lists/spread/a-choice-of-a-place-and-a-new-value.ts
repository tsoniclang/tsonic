class A { n: int32; constructor(n: int32) { this.n = n; } }
function made(): A[] { return []; }
export function run(f: boolean): uint32 { let a: A[] = []; const l = [...(f ? a : made())]; return l.count; }