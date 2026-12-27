interface Left { left(): int32; }
interface Right { right(): int32; }
class Both<T extends Left & Right> {}
function use<F extends typefn<[Left]>>(): int32 { return 1; }
export function run(): int32 { return use<Both>(); }