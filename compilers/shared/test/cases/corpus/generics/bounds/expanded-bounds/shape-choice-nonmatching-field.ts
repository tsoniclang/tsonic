type A<F extends { n: int32 } | { n: string }> = int32;
type BadShape = { n: int16 };
type B = A<BadShape>;
