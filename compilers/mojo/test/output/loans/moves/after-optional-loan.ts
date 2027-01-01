// A value is lent into an optional input and moved afterwards, while an object with an open change is still used.
import { move } from "lang:ownership";
class Log {
    count: uint32;
    constructor() {
        this.count = 0;
    }
}
class Changer {
    private log: mut<Log, log>;
    private other: mut<Log, other>;
    constructor(log: mut<Log>, other: mut<Log>) {
        this.log = log;
        this.other = other;
    }
    add(this: mut<Changer>, n: uint32): void {
        this.log.count += n;
        this.other.count += 1;
    }
}
class Item {
    readonly name: uint32[];
    constructor(name: owned<uint32[]>) {
        this.name = move(name);
    }
}
class Header {
    readonly receiver: Item | null;
    readonly label: uint32[];
    constructor(receiver: owned<Item | null>, label: owned<uint32[]>) {
        this.receiver = move(receiver);
        this.label = move(label);
    }
}
function size(item: Item | null): uint32 {
    return item === null ? 0 : item.name.len();
}
function kept(item: owned<Item>): uint32 {
    return item.name.len();
}
function made(n: uint32): Item | null {
    return n === 0 ? null : new Item([1, 2, 3, 4]);
}
function one(changer: mut<Changer>, n: uint32): uint32 {
    const item = made(n);
    if (item === null) {
        return 0;
    }
    const before = size(item);
    const after = kept(move(item));
    changer.add(before);
    return after;
}
function many(changer: mut<Changer>): uint32 {
    let items: Item[] = [new Item([1, 2, 3, 4, 5]), new Item([1])];
    const before = size(items[0]);
    const rest = move(items);
    changer.add(before);
    return rest.len();
}
function parts(changer: mut<Changer>, header: owned<Header>): uint32 {
    const before = size(header.receiver);
    const { receiver, label } = move(header);
    changer.add(before);
    return size(receiver) + label.len();
}
export function main(): void {
    let log = new Log();
    let other = new Log();
    let changer = new Changer(log, other);
    const a = one(changer, 1);
    const b = many(changer);
    const c = parts(changer, new Header(new Item([1, 2, 3]), [4, 5]));
    if (a !== 4 || b !== 2 || c !== 5) {
        throw new Error("result");
    }
    if (log.count !== 12) {
        throw new Error("count");
    }
}
