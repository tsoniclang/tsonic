// JS hosts do not offer the native platform:io broker. Supply the types
// around the reviewed retire body. The cursor and guard are ordinary source
// so the compiler selects their bodies and the real replacement operations.
export const surroundings = `
import { replace } from "lang:storage";
import { operators } from "lang:arithmetic";
import { drop } from "lang:classes";
type Resume = (error: owned<Error | null>) => void;
type Ticket = { resume: Resume };
type Item<K, V> = { key: K; value: V };
type Entry<K, V> = { key: borrow<K>; value: borrow<V> };

class Entries<K, V> {
    private readonly source: borrow<Item<K, V>[], source>;
    private index: uint32;
    constructor(source: Item<K, V>[]) {
        this.source = source;
        this.index = 0;
    }
    [operators.next](this: mut<Entries<K, V>>): origins<Entry<K, V> | null, source> {
        const at = this.index;
        if (at >= this.source.len()) return null;
        this.index += 1;
        const row: borrow<Item<K, V>> = this.source[at];
        return { key: row.key, value: row.value };
    }
}

class Map<K, V> {
    rows: Item<K, V>[];
    constructor() { this.rows = []; }
    [operators.iterate](this: Map<K, V>): origins<Entries<K, V>, this> {
        return new Entries<K, V>(this.rows);
    }
}

function check(error: owned<Error | null>): void {
    if (error === null || error.message !== "Executor ended") throw new Error("delivery");
}
class Book {
    tickets: Ticket[];
    notifications: Map<uint64, Resume>;
    budget: uint32;
    armed: boolean;
    ended: boolean;
    constructor() {
        this.tickets = [{ resume: check }, { resume: check }];
        this.notifications = new Map<uint64, Resume>();
        this.budget = 2;
        this.armed = true;
        this.ended = false;
    }
}
class Guard {
    value: Book;
    constructor() { this.value = new Book(); }
    @drop unlock(this: mut<Guard>): void {}
}
class Registry {
    lock(): Guard { return new Guard(); }
}
class Posts {
    retire(ending: boolean): boolean | null { return ending; }
}
class Broker {
    readonly book: Registry;
    readonly posts: Posts;
    readonly driver: int32;
    constructor() {
        this.book = new Registry();
        this.posts = new Posts();
        this.driver = 1;
    }
    retire(keepPair: boolean): void {
        if (keepPair) throw new Error("registration");
    }
}
function ring(driver: int32): void {
    if (driver !== 1) throw new Error("ring");
}
`;

export const entry = `
export function shutdown(): void {
    retire(new Broker(), null, true);
}
`;
