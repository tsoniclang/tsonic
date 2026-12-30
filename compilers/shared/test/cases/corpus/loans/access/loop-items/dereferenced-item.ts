class Entry { id: int32; constructor(id: int32) { this.id = id; } read(): int32 { return this.id; } }
class Held {
    owner: Entry;
    constructor(owner: owned<Entry>) { this.owner = move(owner); }
    [operators.deref](this: Held): borrow<Entry, this> { return this.owner; }
}
class View { entry: borrow<Entry, x>; constructor(x: Entry) { this.entry = x; } }
class Rows {
    items: Held[];
    constructor() { this.items = []; }
    drain(this: mut<Rows>): int32 {
        const detached = replace(this.items, []);
        let sum: int32 = 0;
        for (const item of detached) { sum = sum * 10 + item.value.read(); }
        return sum;
    }
}
function view(held: Held): View { return new View(held.value); }
export function run(): int32 {
    let rows = new Rows();
    rows.items.push(new Held(new Entry(4)));
    rows.items.push(new Held(new Entry(2)));
    return view(rows.items[1]).entry.id * 100 + rows.drain();
}
