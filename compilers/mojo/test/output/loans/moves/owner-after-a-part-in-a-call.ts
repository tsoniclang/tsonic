// A list moves after a call that read a part of one of its items, while an object that changes two logs still exists.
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
class Place {
    readonly at: uint32;
    constructor(at: uint32) {
        this.at = at;
    }
}
class Item {
    readonly place: Place;
    constructor(place: uint32) {
        this.place = new Place(place);
    }
}
class Book {
    private readonly sizes: uint32[];
    constructor(sizes: owned<uint32[]>) {
        this.sizes = move(sizes);
    }
    span(place: Place): uint32 {
        return this.sizes[place.at];
    }
}
class Shelf {
    private readonly kept: Book;
    constructor(kept: owned<Book>) {
        this.kept = move(kept);
    }
    book(): borrow<Book, this> {
        return this.kept;
    }
}
function itemAt(items: Item[], at: uint32): borrow<Item, items> {
    return items[at];
}
function deep(log: mut<Log>, round: uint32, span: uint32): boolean {
    log.count += 1;
    return span < 9 + round;
}
function total(items: owned<Item[]>): uint32 {
    return items.len();
}
function work(shelf: Shelf, reports: mut<Log>): uint32 {
    let log = new Log();
    let other = new Log();
    let changer = new Changer(log, other);
    let round: uint32 = 0;
    while (true) {
        let items: Item[] = [new Item(1), new Item(2)];
        if (!deep(reports, round, shelf.book().span(itemAt(items, 0).place))) {
            return 0;
        }
        const count = total(move(items));
        changer.add(count);
        round += count;
        if (round > 3) {
            return round;
        }
    }
}
export function main(): void {
    let reports = new Log();
    if (work(new Shelf(new Book([5, 6, 7])), reports) !== 4) {
        throw new Error("items");
    }
}
