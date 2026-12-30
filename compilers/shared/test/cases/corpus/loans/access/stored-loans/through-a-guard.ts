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

class Later {
    turns: mut<Turns, turns>;
    constructor(turns: mut<Turns>) {
        this.turns = turns;
    }
    add(this: mut<Later>, x: int32): void {
        this.turns.add(x);
    }
}

class Watch {
    readonly turns: borrow<Turns, turns>;
    constructor(turns: Turns) {
        this.turns = turns;
    }
    look(this: Watch): int32 {
        return this.turns.look();
    }
}

function change(turns: mut<Turns>): void {
    turns.add(10);
}

function kept(guard: mut<Guard>): void {
    let later = new Later(guard.value);
    later.add(100);
    later.add(200);
}

function seen(guard: Guard): string {
    const turns: borrow<Turns> = guard.value;
    turns.look();
    turns.look();
    const watch = new Watch(guard.value);
    watch.look();
    return `${turns.n} ${turns.items.len()} ${guard.value.look()}`;
}

async function pause(): Task<void> {}

export function run(): string {
    let guard = new Guard();
    let turns: mut<Turns> = guard.value;
    turns.add(1);
    change(turns);
    const first = seen(guard);
    kept(guard);
    return `${first} ${seen(guard)}`;
}

export async function wait(): Task<string> {
    let guard = new Guard();
    let turns: mut<Turns> = guard.value;
    turns.add(1);
    await pause();
    turns.add(2);
    let later = new Later(guard.value);
    await pause();
    later.add(3);
    const watched: borrow<Turns> = guard.value;
    watched.look();
    await pause();
    watched.look();
    return seen(guard);
}
