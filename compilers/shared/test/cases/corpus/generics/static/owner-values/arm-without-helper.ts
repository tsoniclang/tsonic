class C<N extends comptime<int32>> {
    static readonly x: int32 | string = N;
    read(): int32 { return is<int32>(C.x) ? 1 : 0; }
}
export function run(): int32 { return new C<2>().read() + new C<5>().read(); }