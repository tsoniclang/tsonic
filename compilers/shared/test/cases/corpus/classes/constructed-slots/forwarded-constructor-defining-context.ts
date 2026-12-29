class Dim<N extends comptime<uint32>> { size(): uint32 { return N; } }
function make<N extends comptime<uint32>>(): Dim<N> { const extent = N; return new Dim<extent>(); }
function test(): Dim<5> { return make<5>(); }
export function run(): uint32 {
    const value = test();
    return value.size();
}