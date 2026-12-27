class Dim<N extends comptime<uint32>> implements ImplicitlyCopyable { count(): uint32 { return N; } }
const size: uint32 = 4;
class Field {
    dim: Dim<size>;
    constructor(dim: Dim<size>) { this.dim = dim; }
    read(): Dim<4> { return this.dim; }
}
export function run(): uint32 {
    const field = new Field(new Dim<size>());
    return field.read().count();
}