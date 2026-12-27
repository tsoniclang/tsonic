interface Ordered { rank(): int32; }
interface I { m<F extends typefn<[Ordered]>>(): int32; }
export class C implements I { m<G extends typefn<[Ordered]>>(): int32 { return 1; } }