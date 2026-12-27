interface Left { left(): int32; }
interface Right { right(): int32; }
class OnlyLeft<T extends Left> {}
type Use<F extends typefn<[Right]>> = int32;
export function run(): int32 { const x: Use<OnlyLeft> = 1; return x; }