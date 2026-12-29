import { operators } from "lang:arithmetic";
import { NonNull } from "lang:capabilities";
import { Key } from "./collections/buckets";
import { Entries, Keys, Unit } from "./collections/cursor";
import { Order } from "./collections/order";

export type { Key, Integers } from "./collections/buckets";
export { hash } from "./collections/buckets";
export type { Entry, Entries, Keys } from "./collections/cursor";

export class Map<K extends Key, V> {
    private rows: Order<K, V>;

    constructor() {
        this.rows = new Order<K, V>();
    }

    len(): uint32 {
        return this.rows.len();
    }
    reserve(this: mut<Map<K, V>>, additional: uint32): void {
        this.rows.reserve(additional);
    }
    clear(this: mut<Map<K, V>>): void {
        this.rows.clear();
    }
    containsKey(key: K): boolean {
        return this.rows.find(key) !== null;
    }

    get<U extends NonNull>(this: Map<K, U>, key: K): borrow<U | null, this> {
        const link = this.rows.find(key);
        if (link === null) {
            return null;
        }
        return this.rows.row(link).value;
    }

    [operators.index](this: Map<K, V>, key: K): borrow<V, this> {
        return this.rows.row(this.rows.require(key)).value;
    }

    [operators.indexMut](this: mut<Map<K, V>>, key: K): mut<V, this> {
        return this.rows.change(key);
    }

    set(this: mut<Map<K, V>>, key: K, value: owned<V>): void {
        this.rows.set(key, move(value));
    }

    replace<U extends NonNull>(this: mut<Map<K, U>>, key: K, value: owned<U>): origins<U | null, this> {
        return this.rows.exchange(key, move(value));
    }

    remove<U extends NonNull>(this: mut<Map<K, U>>, key: K): origins<U | null, this> {
        return this.rows.remove(key);
    }

    [operators.iterate](this: Map<K, V>): origins<Entries<K, V>, this> {
        return new Entries<K, V>(this.rows);
    }
}

export class Set<K extends Key> {
    private rows: Order<K, Unit>;

    constructor() {
        this.rows = new Order<K, Unit>();
    }

    len(): uint32 {
        return this.rows.len();
    }
    reserve(this: mut<Set<K>>, additional: uint32): void {
        this.rows.reserve(additional);
    }
    clear(this: mut<Set<K>>): void {
        this.rows.clear();
    }
    contains(key: K): boolean {
        return this.rows.find(key) !== null;
    }

    insert(this: mut<Set<K>>, key: K): boolean {
        return this.rows.exchange(key, new Unit()) === null;
    }

    remove(this: mut<Set<K>>, key: K): boolean {
        return this.rows.remove(key) !== null;
    }

    [operators.iterate](this: Set<K>): origins<Keys<K>, this> {
        return new Keys<K>(this.rows);
    }
}
