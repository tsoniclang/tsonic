class View {
    n: borrow<int32, n>;
    offset: int32;
    constructor(n: int32, offset: int32) { this.n = n; this.offset = offset; }
}
export function advance(view: mut<View>): void {
    const n: borrow<int32> = view.offset;
    view = new View(n, view.offset + 1);
}