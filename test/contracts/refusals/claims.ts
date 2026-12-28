import { Unsafe } from "lang:unsafe";
import { Sendable } from "lang:capabilities";

class Ticket implements Unsafe<Sendable> {
    readonly id: int32;
    constructor(id: int32) { this.id = id; }
}

class Parcel<T> implements Unsafe<Sendable, Sendable<T>> {
    readonly content: T;
    constructor(content: owned<T>) { this.content = move(content); }
}

function requireTransfer<T extends Sendable>(value: T): void {}

export function main(): void {
    const data = new Parcel<Ticket>(new Ticket(7));
    requireTransfer<Ticket>(data.content);
    requireTransfer<Parcel<Ticket>>(data);
    if (data.content.id !== 7) throw new Error("conditional transfer");
}
