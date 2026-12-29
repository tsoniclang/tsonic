interface Ordered { rank(): int32; }
type Use<F extends typefn<[Ordered]>> = F<int32>;