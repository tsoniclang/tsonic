class Count { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
async function ready(count: owned<Shared<Count>>): Task<void> { count.value.n.store(count.value.n.load() + 1); }
function pass(count: Shared<Count>): Task<void> { const pending = ready(copy(count)); return move(pending); }
export function main(): void {
    const count = new Shared<Count>(new Count());
    for (let i: int32 = 0; i < 10000; i += 1) pass(count);
    if (count.value.n.load() !== 10000) throw new Error("missing starts");
}