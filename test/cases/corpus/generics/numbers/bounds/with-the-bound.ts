type Box<X extends int32 | float64> = X;
function use<F extends typefn<1>>(): int32 { return 1; }
export function run(): int32 { return use<Box>(); }