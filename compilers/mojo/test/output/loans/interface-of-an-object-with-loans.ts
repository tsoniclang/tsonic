// The object behind an interface holds a loan whose owner is not the object.
class Rows {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
interface Components {
    count(): int32;
}
class Parts implements Components {
    readonly rows: borrow<Rows, rows>;
    seen: mut<Rows, seen>;
    constructor(rows: Rows, seen: mut<Rows>) {
        this.rows = rows;
        this.seen = seen;
    }
    count(): int32 {
        return this.rows.n + this.seen.n;
    }
}
class Construction {
    readonly start: int32;
    readonly parts: borrow<Components, parts>;
    constructor(start: int32, parts: Components) {
        this.start = start;
        this.parts = parts;
    }
    total(): int32 {
        return this.start + this.parts.count();
    }
}
function clone(parts: Components): int32 {
    const construction = new Construction(1, parts);
    return construction.total();
}
function optional(parts: Components | null): int32 {
    return parts === null ? 0 : parts.count();
}
export function main(): void {
    const rows = new Rows(3);
    let seen = new Rows(4);
    const parts = new Parts(rows, seen);
    if (clone(parts) !== 8 || optional(parts) !== 7) {
        throw new Error("parts");
    }
}
