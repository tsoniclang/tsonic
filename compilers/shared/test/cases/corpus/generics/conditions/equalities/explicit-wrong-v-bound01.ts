type Bound<X, V extends X> = V;
type B = Bound<int32, string>;
