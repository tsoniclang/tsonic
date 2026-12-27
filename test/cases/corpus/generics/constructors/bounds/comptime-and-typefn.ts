type A<F extends typefn<[comptime<uint32>]>> = int32;
type B<F extends typefn<[typefn<1>]>> = int32;