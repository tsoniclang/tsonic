interface Source { next(this: mut<this>): uint32; }
class Grower implements Source { list: mut<int32[]>; constructor(list: mut<int32[]>) { this.list = list; } next(this: mut<Grower>): uint32 { this.list.push(3); return 1; } }
export function run(): int32 { let xs: int32[] = [1, 2]; let source: Source = new Grower(xs); return xs[source.next()]; }