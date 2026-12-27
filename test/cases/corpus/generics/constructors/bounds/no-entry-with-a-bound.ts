type A<F extends typefn<[_]>> = int32;
type B<F extends typefn<[_, _]>> = int32;
type C<F extends typefn<[]>> = int32;