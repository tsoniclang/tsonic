class Cells<N extends comptime<uint32>> {
    size(): uint32 { return N; }
}

function pass<F extends typefn<[comptime<uint32>]>>(x: F<5>): borrow<F<5>, x> {
    return x;
}

export function run(): int32 {
    const row = new Cells<5>();
    return int32(pass<Cells>(row).size());
}
