type A<F extends Clone & (int32 | float64)> = int32;
type B = A<int16>;
