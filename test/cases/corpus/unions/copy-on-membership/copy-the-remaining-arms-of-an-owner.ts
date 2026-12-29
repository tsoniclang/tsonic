class Box { n: int32; constructor() { this.n = 8; } }
type Value = string | int32 | Box;
function test(v: owned<Value>): string {
    if (is<Box>(v)) return "box";
    const left: int32 | string = v.clone();
    return is<string>(left) ? left : `n${left}`;
}
export function run(): string { return test("first") + test(5) + test(new Box()); }