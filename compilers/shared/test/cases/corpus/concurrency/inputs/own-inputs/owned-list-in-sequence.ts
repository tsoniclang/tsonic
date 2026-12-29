function* sizes<T>(xs: owned<T[]>, extra: owned<T>): Sequence<uint32> {
    let held = move(xs);
    yield held.len();
    held.push(move(extra));
    yield held.len();
}
export function run(): uint32 {
    let n: uint32 = 0;
    for (const size of sizes<int32>([5], 6)) n = n * 10 + size;
    return n;
}
