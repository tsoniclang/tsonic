import { drop } from "lang:classes";
import { NonNull } from "lang:capabilities";
import { Block, allocate, capacity, put, read, edit, transfer, end, take } from "lang:storage";
import { unsafe } from "lang:unsafe";
import { replace } from "../ownership";
import { Key, KeyIndex } from "./buckets";

// A link is the physical index plus one. Zero terminates a chain.
// The reverse field end order of Row retires value before key.
type Row<K, V> = { key: K, value: V };
type Link = { previous: uint32, next: uint32, live: boolean };

export class Order<K extends Key, V> {
    private index: KeyIndex<K>;
    private data: Block<Row<K, V>>;
    private links: Link[];
    private head: uint32;
    private tail: uint32;
    private free: uint32;

    constructor() {
        this.index = new KeyIndex<K>();
        this.data = allocate<Row<K, V>>(0);
        this.links = [];
        this.head = 0;
        this.tail = 0;
        this.free = 0;
    }

    len(): uint32 { return this.index.len(); }

    first(): uint32 { return this.head; }
    next(link: uint32): uint32 { return this.links[link - 1].next; }

    row(link: uint32): borrow<Row<K, V>, this> {
        if (link === 0 || !this.links[link - 1].live) throw new Error("The key is not in the map");
        return unsafe(() => read(this.data, link - 1));
    }

    find(key: K): uint32 | null { return this.index.find(key); }

    require(key: K): uint32 {
        const link = this.find(key);
        if (link === null) throw new Error("The key is not in the map");
        return link;
    }

    change(this: mut<Order<K, V>>, key: K): mut<V, this> {
        const link = this.require(key);
        return unsafe(() => edit(this.data, link - 1)).value;
    }

    reserve(this: mut<Order<K, V>>, additional: uint32): void {
        const live = this.len();
        if (additional > 4294967295 - live) throw new Error("The result does not fit the type");
        const needed = live + additional;
        const old = capacity(this.data);
        if (needed <= old) return;
        const twice: uint32 = old > 2147483647 ? 4294967295 : old * 2;
        const n = twice > needed ? twice : needed;
        this.links.reserve(n - this.links.len());
        let target = allocate<Row<K, V>>(n);
        // No callbacks, allocation or failure after the first transfer.
        // Preserve physical indices, including holes and all cursor links.
        let link = this.head;
        while (link !== 0) {
            const at = link - 1;
            unsafe(() => transfer(target, at, this.data, at, 1));
            link = this.links[at].next;
        }
        this.data = move(target);
    }

    // The key is absent. Complete the potentially failing index admission
    // before linking the row. The following writes have reserved capacity.
    private append(this: mut<Order<K, V>>, key: K, value: owned<V>): void {
        this.reserve(1);
        const link = this.free === 0 ? this.links.len() + 1 : this.free;
        this.index.set(key, link);
        const item: Link = { previous: this.tail, next: 0, live: true };
        if (this.free === 0) this.links.push(move(item));
        else {
            this.free = this.links[link - 1].next;
            this.links[link - 1] = move(item);
        }
        const row: Row<K, V> = { key, value: move(value) };
        unsafe(() => put(this.data, link - 1, move(row)));
        if (this.tail === 0) this.head = link;
        else this.links[this.tail - 1].next = link;
        this.tail = link;
    }

    set(this: mut<Order<K, V>>, key: K, value: owned<V>): void {
        const link = this.find(key);
        if (link === null) {
            this.append(key, move(value));
            return;
        }
        // Ordinary assignment saves the RHS and installs it on both exits
        // of the displaced value's end. The original key stays in place.
        unsafe(() => edit(this.data, link - 1)).value = move(value);
    }

    exchange<U extends NonNull>(this: mut<Order<K, U>>, key: K, value: owned<U>): U | null {
        const link = this.find(key);
        if (link === null) {
            this.append(key, move(value));
            return null;
        }
        return replace(unsafe(() => edit(this.data, link - 1)).value, move(value));
    }

    private detach(this: mut<Order<K, V>>, link: uint32): void {
        const at = link - 1;
        const previous = this.links[at].previous;
        const next = this.links[at].next;
        const key: K = this.row(link).key;
        this.index.remove(key);
        if (previous === 0) this.head = next;
        else this.links[previous - 1].next = next;
        if (next === 0) this.tail = previous;
        else this.links[next - 1].previous = previous;
        this.links[at] = { previous: 0, next: this.free, live: false };
        this.free = link;
    }

    remove<U extends NonNull>(this: mut<Order<K, U>>, key: K): U | null {
        const link = this.find(key);
        if (link === null) return null;
        this.detach(link);
        const { key: retired, value } = unsafe(() => take(this.data, link - 1));
        return move(value);
    }

    clear(this: mut<Order<K, V>>): void {
        let last: Error | null = null;
        while (this.tail !== 0) {
            const link = this.tail;
            this.detach(link);
            try { unsafe(() => end(this.data, link - 1)); }
            catch (error) { last = move(error); }
        }
        this.index.clear();
        this.links.clear();
        this.free = 0;
        if (last !== null) throw move(last);
    }

    @drop close(this: mut<Order<K, V>>): void { this.clear(); }
}
