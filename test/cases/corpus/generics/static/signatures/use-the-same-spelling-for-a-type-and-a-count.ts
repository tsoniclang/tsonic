class Dim<N extends comptime<uint32>> implements ImplicitlyCopyable { count(): uint32 { return N; } }
type size = Dim<size>;
const size: uint32 = 4;
export function run(): uint32 {
    const d: size = new Dim<size>();
    const four: Dim<4> = d;
    return four.count();
}