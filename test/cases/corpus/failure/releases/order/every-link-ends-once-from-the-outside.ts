class Mark {
    n: int32;
    expected: Shared<Atomic<int32>>;
    constructor(n: int32, count: owned<Shared<Atomic<int32>>>) { this.n = n; this.expected = move(count); }
    @drop end(this: mut<Mark>): void {
        const want = this.expected.value.load();
        this.expected.value.store(want === this.n ? want - 1 : -1);
    }
}
@reference class Link {
    next: Link | null; mark: Mark;
    constructor(n: int32, expected: owned<Shared<Atomic<int32>>>, next: owned<Link | null>) {
        this.next = move(next); this.mark = new Mark(n, move(expected));
    }
}
function chain(n: int32, expected: Shared<Atomic<int32>>): void {
    let last: Link | null = null;
    for (let i: int32 = 1; i <= n; i += 1) last = new Link(i, copy(expected), move(last));
}
export function run(n: int32): int32 {
    const expected = new Shared<Atomic<int32>>(new Atomic<int32>(n));
    chain(n, expected);
    return expected.value.load();
}