interface Ordered { rank(): int32; }
type A<F extends typefn<[Copyable & Copyable]>> = int32;
type B<F extends typefn<[Ordered & Ordered]>> = int32;