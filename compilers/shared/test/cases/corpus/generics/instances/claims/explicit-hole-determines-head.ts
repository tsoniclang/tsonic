class Pair<A, B> {}
function made<F extends typefn<1>, A>(x: F<A>): int32 { return 1; }
export function run(): int32 { return made<Pair<_, string>, int32>(new Pair<int32, string>()); }
