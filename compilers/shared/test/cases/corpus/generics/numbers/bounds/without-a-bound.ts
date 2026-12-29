type Box<X> = X;
function use<F extends typefn<1>>(): int32 { return 1; }
export function run(): int32 { return use<Box>(); }