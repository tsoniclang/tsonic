interface Ordered { rank(): int32; }
type One<F extends typefn<1>> = int32;
type More<F extends typefn<[Ordered]>> = One<F>;
type Asks<F extends typefn<[Ordered]>> = int32;
type Less<F extends typefn<[Ordered & Copyable]>> = Asks<F>;