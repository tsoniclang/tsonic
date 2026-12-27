interface View { get(): int32; }
class Item implements View { n: int32; constructor(n: int32) { this.n = n; } get(): int32 { return this.n; } }
function work(): int32 {
    const v: View = new Item(7);
    return v.get();
}
const answer: int32 = work();
export function run(): int32 { return answer; }
export function direct(): int32 { return work(); }