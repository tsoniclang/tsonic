interface Ordered { rank(): int32; }
type Twice<F extends typefn<[Ordered]>, T extends Ordered> = F<F<T>>;