import { operators } from "lang:arithmetic";
import { UnsafeCell, access, enclose, inspect } from "lang:cell";
import { unsafe } from "lang:unsafe";

class Turns {
    n: int32;
    items: int32[];
    private readonly reads: UnsafeCell<int32>;
    constructor() {
        this.n = 0;
        this.items = [];
        this.reads = enclose<int32>(0);
    }
    add(this: mut<Turns>, x: int32): void {
        this.items.push(x);
        this.n += x;
    }
    // A shared loan can change a cell.
    look(this: Turns): int32 {
        let reads: mut<int32> = unsafe(() => access(this.reads));
        reads = reads + 1;
        return unsafe(() => inspect(this.reads));
    }
}

// No class and no closure keeps a loan here. Only the waits need its place.
// The guard reaches the value through a call that gives a loan and is no place.
class Guard {
    private readonly state: UnsafeCell<Turns>;
    constructor() {
        this.state = enclose(new Turns());
    }
    [operators.deref](this: Guard): borrow<Turns, this> {
        return unsafe(() => inspect(this.state));
    }
    [operators.derefMut](this: mut<Guard>): mut<Turns, this> {
        return unsafe(() => access(this.state));
    }
}

async function pause(): Task<void> {}

export async function run(): Task<string> {
    let guard = new Guard();
    let turns: mut<Turns> = guard.value;
    turns.add(1);
    await pause();
    turns.add(2);
    const watched: borrow<Turns> = guard.value;
    const before = watched.look();
    await pause();
    const after = watched.look();
    return `${guard.value.n} ${guard.value.items.len()} ${before} ${after}`;
}
