import { wrappingAdd } from "lang:arithmetic";
import { replace } from "../ownership";
import { Atomic } from "../atomic";
import { Mutex } from "../mutex";
import { Rc } from "../rc";

// A Node emission uses a stable snapshot. Live delivery additionally checks id.
export class Entry<F> {
    readonly id: Atomic<uint64>;
    readonly handler: F;
    readonly once: boolean;
    private readonly fired: Atomic<boolean>;

    constructor(id: uint64, handler: owned<F>, once: boolean) {
        this.id = new Atomic<uint64>(id);
        this.handler = move(handler);
        this.once = once;
        this.fired = new Atomic<boolean>(false);
    }

    claim(): boolean {
        if (this.fired.load()) {
            return false;
        }
        this.fired.store(true);
        return true;
    }
}

function pending<F>(handler: owned<F>): Rc<Entry<F>> {
    return new Rc<Entry<F>>(new Entry<F>(0, move(handler), false));
}

export class List<F> {
    entries: Rc<Entry<F>>[];
    private saved: Rc<Rc<Entry<F>>[]> | null;
    private warned: boolean;
    private next: uint64;

    constructor() {
        this.entries = [];
        this.saved = null;
        this.warned = false;
        this.next = 1;
    }

    allocate(this: mut<List<F>>): uint64 {
        if (this.next === 0) {
            throw new Error("Listener limit reached");
        }
        const id = this.next;
        this.next = wrappingAdd(this.next, 1);
        return id;
    }

    add(this: mut<List<F>>, id: uint64, handler: owned<F>, once: boolean, first: boolean, maximum: uint32): boolean {
        const item = new Rc<Entry<F>>(new Entry<F>(id, move(handler), once));
        return this.publish(move(item), first, maximum);
    }

    private publish(this: mut<List<F>>, item: owned<Rc<Entry<F>>>, first: boolean, maximum: uint32): boolean {
        this.saved = null;
        if (first) {
            this.entries.insert(0, move(item));
        } else {
            this.entries.push(move(item));
        }
        if (maximum === 0 || this.warned || this.entries.len() <= maximum) {
            return false;
        }
        this.warned = true;
        return true;
    }

    append(this: mut<List<F>>, handler: owned<F>): uint64 {
        return this.admit(pending<F>(move(handler)));
    }

    static appendLocked<T>(list: Rc<Mutex<List<T>>>, handler: owned<T>): uint64 {
        const item = pending<T>(move(handler));
        let guard = list.value.lock();
        return guard.value.admit(item.clone());
    }

    private admit(this: mut<List<F>>, item: owned<Rc<Entry<F>>>): uint64 {
        const id = this.allocate();
        item.value.id.store(id);
        this.publish(move(item), false, 0);
        return id;
    }

    copyEntries(): Rc<Entry<F>>[] {
        let result: Rc<Entry<F>>[] = [];
        result.reserve(this.entries.len());
        for (const entry of this.entries) {
            result.push(entry.clone());
        }
        return move(result);
    }

    snapshot(this: mut<List<F>>): Rc<Rc<Entry<F>>[]> {
        if (this.saved !== null) {
            return this.saved.clone();
        }
        const values = new Rc<Rc<Entry<F>>[]>(this.copyEntries());
        this.saved = values.clone();
        return move(values);
    }

    remove(this: mut<List<F>>, id: uint64): Rc<Entry<F>> | null {
        for (let i: uint32 = 0; i < this.entries.len(); i += 1) {
            if (this.entries[i].value.id.load() === id) {
                this.saved = null;
                if (this.entries.len() === 1) {
                    this.warned = false;
                }
                this.entries[i].value.id.store(0);
                return this.entries.remove(i);
            }
        }
        return null;
    }

    drain(this: mut<List<F>>): Rc<Entry<F>>[] {
        this.warned = false;
        this.saved = null;
        const detached = replace(this.entries, []);
        for (const entry of detached) {
            entry.value.id.store(0);
        }
        return move(detached);
    }
}
