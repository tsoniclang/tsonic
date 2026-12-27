class Dim<N extends comptime<uint32>> { size(): uint32 { return N; } }
function make(): Dim<3> { return new Dim<3>(); }
export function run(): uint32 {
    const value = make();
    return value.size();
}