class Pair<A, B> {}
type Wrap<T> = Pair<T, T>;
function test(value: Wrap<int32> | boolean): boolean { return is<Wrap<_> | Pair<_, int32>>(value); }
export function run(): boolean { return test(new Pair<int32, int32>()) && !test(false); }