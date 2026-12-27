type Id<T extends int32 | float64> = T;
type Both<F extends typefn<[int32 | float64]>> = F<int32> | F<float64>;
function add<T extends Both<Id>>(a: T, b: T): T { return a + b; }
export function run(): int32 { return add(1, 2); }