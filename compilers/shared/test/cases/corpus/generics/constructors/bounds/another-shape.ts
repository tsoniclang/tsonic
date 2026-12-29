type Use<F extends typefn<[{ x: int32 }]>> = F<{ y: int32 }>;
type Good<F extends typefn<[{ x: int32 }]>> = F<{ x: int32, y: int32 }>;