type Cycle<X, V extends W, W extends V> = V;
type C = Cycle<int32>;
