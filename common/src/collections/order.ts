import { NonNull } from "lang:capabilities";
import { replace } from "../ownership";
import { Key, KeyIndex } from "./buckets";
import { Row, Rows } from "./rows";

export class Order<K extends Key, V> {
    private data: Rows<K, V>;
    private index: KeyIndex<K>;

    constructor() {
        this.data = new Rows<K, V>();
        this.index = new KeyIndex<K>();
    }

    len(): uint32 { return this.index.len(); }
    first(): uint32 { return this.data.first(); }
    next(link: uint32): uint32 { return this.data.next(link); }
    row(link: uint32): borrow<Row<K, V>, this> { return this.data.row(link); }
    find(key: K): uint32 | null { return this.index.find(key, this.data); }

    require(key: K): uint32 {
        const link = this.find(key);
        if (link === null) throw new Error("The key is not in the map");
        return link;
    }

    change(this: mut<Order<K, V>>, key: K): mut<V, this> {
        const link = this.require(key);
        return this.data.change(link);
    }

    reserve(this: mut<Order<K, V>>, additional: uint32): void {
        const live = this.len();
        if (additional > 4294967295 - live) throw new Error("The result does not fit the type");
        const needed = live + additional;
        this.data.reserve(needed);
        this.index.reserve(needed, this.data);
    }

    private append(this: mut<Order<K, V>>, key: K, value: owned<V>): void {
        this.reserve(1);
        const placement = this.index.set(key, this.data.vacancy());
        this.data.append(key, move(value), move(placement));
    }

    set(this: mut<Order<K, V>>, key: K, value: owned<V>): void {
        const link = this.find(key);
        if (link === null) this.append(key, move(value));
        else {
            // Assignment installs the saved RHS even on a failing end.
            const place: mut<V> = this.data.change(link);
            place = move(value);
        }
    }

    exchange<U extends NonNull>(this: mut<Order<K, U>>, key: K, value: owned<U>): U | null {
        const link = this.find(key);
        if (link === null) {
            this.append(key, move(value));
            return null;
        }
        return replace(this.data.change(link), move(value));
    }

    remove<U extends NonNull>(this: mut<Order<K, U>>, key: K): U | null {
        const link = this.index.remove(key, this.data);
        if (link === null) return null;
        return this.data.remove(link);
    }

    clear(this: mut<Order<K, V>>): void {
        this.index.clear();
        this.data.clear();
    }
}
