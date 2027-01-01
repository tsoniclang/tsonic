// A choice in a generic body has the type of the declaration and not the one of the first application.
class Key<T> {
    readonly position: uint32;
    constructor(position: uint32) {
        this.position = position;
    }
}
class Sets<T> {
    private readonly members: Key<T>[];
    constructor() {
        this.members = [new Key<T>(4), new Key<T>(2)];
    }
    at(i: uint32): Key<T> {
        return new Key<T>(this.members[i].position);
    }
    smaller(left: uint32, right: uint32): Key<T> {
        const before = this.at(left).position <= this.at(right).position;
        const next = before ? this.at(left) : this.at(right);
        return move(next);
    }
}
class Region {}
class Slot {}
export function main(): void {
    const regions = new Sets<Region>();
    const slots = new Sets<Slot>();
    if (regions.smaller(0, 1).position !== 2 || slots.smaller(1, 0).position !== 2) {
        throw new Error("sets");
    }
}
