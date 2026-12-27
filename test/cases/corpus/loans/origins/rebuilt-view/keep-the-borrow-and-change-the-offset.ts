class View {
    n: borrow<int32, n>;
    offset: int32;
    constructor(n: int32, offset: int32) { this.n = n; this.offset = offset; }
}
function advance(view: mut<View>): void {
    view = new View(view.n, view.offset + 1);
}
export function run(n: int32): int32 {
    let view = new View(n, 2);
    advance(view);
    return view.n + view.offset;
}