function bad(): void { throw new Error("bad"); }
class Test<N extends comptime<int32>> {
    @drop dispose(this: mut<Test<N>>): void { bad(); }
}
function work(): int32 { const a = new Test<1>(); return 7; }
const a = work();
const b = work();
export function run(): int32 { return a + b; }