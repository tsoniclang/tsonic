class C { }
type A<F extends typefn<[C]>> = int32;
type B<F extends typefn<[int32]>> = int32;
type D<F extends typefn<[int32 | string]>> = int32;