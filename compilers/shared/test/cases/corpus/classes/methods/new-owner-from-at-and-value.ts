class Bag { n: int32; text: string; constructor(n: int32) { this.n = n; this.text = "t"; } }
class Box {
    n: int32;
    constructor(n: int32) { this.n = n; }
    at(): Bag { return new Bag(this.n); }
    value(): Bag { return new Bag(this.n + 1); }
}
function use(bag: Bag): int32 { return bag.n; }
export function run(): int32 {
    let box = new Box(10);
    const first = box.at();
    const second = box.value();
    box.n = 100;
    const sum = use(first) + use(second);
    return sum + use(box.at()) + box.value().n;
}
