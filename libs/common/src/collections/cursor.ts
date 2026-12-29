import { operators } from "lang:arithmetic";
import { Copy } from "lang:capabilities";
import { Key } from "./buckets";
import { Order } from "./order";

export type Entry<K, V> = { key: borrow<K>; value: borrow<V> };
export class Unit implements Copy {}

export class Entries<K extends Key, V> {
    private readonly source: borrow<Order<K, V>, source>;
    private link: uint32;

    constructor(source: Order<K, V>) {
        this.source = source;
        this.link = source.first();
    }

    [operators.next](this: mut<Entries<K, V>>): origins<Entry<K, V> | null, source> {
        const at = this.link;
        if (at === 0) {
            return null;
        }
        this.link = this.source.next(at);
        const row = this.source.row(at);
        return { key: row.key, value: row.value };
    }
}

export class Keys<K extends Key> {
    private readonly source: borrow<Order<K, Unit>, source>;
    private link: uint32;

    constructor(source: Order<K, Unit>) {
        this.source = source;
        this.link = source.first();
    }

    [operators.next](this: mut<Keys<K>>): borrow<K | null, source> {
        const at = this.link;
        if (at === 0) {
            return null;
        }
        this.link = this.source.next(at);
        return this.source.row(at).key;
    }
}
