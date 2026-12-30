class Box<T> {}
type A<F extends typefn<[comptime<uint32>]>> = int32;
type B = A<Box>;
