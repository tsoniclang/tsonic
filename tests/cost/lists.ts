import { Map } from "common:collections";

// Lists and maps.
export function sieve(limit: uint32): uint32 {
    let marked: boolean[] = [];
    for (let i: uint32 = 0; i < limit; i += 1) {
        marked.push(false);
    }
    let found: uint32 = 0;
    for (let i: uint32 = 2; i < limit; i += 1) {
        if (marked[i]) {
            continue;
        }
        found += 1;
        for (let j = i + i; j < limit; j += i) {
            marked[j] = true;
        }
    }
    return found;
}

function square(size: uint32, first: float64): float64[][] {
    let rows: float64[][] = [];
    for (let i: uint32 = 0; i < size; i += 1) {
        let row: float64[] = [];
        for (let j: uint32 = 0; j < size; j += 1) {
            row.push(first + float64((i * j) % 7));
        }
        rows.push(move(row));
    }
    return move(rows);
}

export function matrix(size: uint32): float64 {
    const left = square(size, 1.0);
    const right = square(size, 2.0);
    let sum = 0.0;
    for (let i: uint32 = 0; i < size; i += 1) {
        for (let j: uint32 = 0; j < size; j += 1) {
            let cell = 0.0;
            for (let k: uint32 = 0; k < size; k += 1) {
                cell += left[i][k] * right[k][j];
            }
            sum += cell;
        }
    }
    return sum;
}

function sift(rows: mut<uint32[]>, from: uint32, count: uint32): void {
    let at = from;
    while (true) {
        let child = at * 2 + 1;
        if (child >= count) {
            return;
        }
        if (child + 1 < count && rows[child + 1] > rows[child]) {
            child += 1;
        }
        if (rows[at] >= rows[child]) {
            return;
        }
        rows.swap(at, child);
        at = child;
    }
}

export function sorted(count: uint32): uint32 {
    let rows: uint32[] = [];
    for (let i: uint32 = 0; i < count; i += 1) {
        rows.push((i * 7919) % 100_003);
    }
    for (let at = count / 2; at > 0; at -= 1) {
        sift(rows, at - 1, count);
    }
    for (let last = count - 1; last > 0; last -= 1) {
        rows.swap(0, last);
        sift(rows, 0, last);
    }
    return rows[count / 3];
}

class Point {
    x: float64;
    y: float64;

    constructor(x: float64, y: float64) {
        this.x = x;
        this.y = y;
    }
    size(): float64 {
        return this.x * this.x + this.y * this.y;
    }
}

export function points(count: int32): float64 {
    let rows: Point[] = [];
    for (let i: int32 = 0; i < count; i += 1) {
        rows.push(new Point(float64(i % 10), 0.5));
    }
    for (let i: uint32 = 0; i < rows.len(); i += 1) {
        rows[i].y += rows[i].x;
    }
    let sum = 0.0;
    for (const row of rows) {
        sum += row.size();
    }
    return sum;
}

export function words(count: int32, name: string): int32 {
    let rows: string[] = [];
    for (let i: int32 = 0; i < count; i += 1) {
        rows.push(`${name} ${i}`);
    }
    let found: int32 = 0;
    for (const row of rows) {
        if (row !== name) {
            found += 1;
        }
    }
    return found;
}

export function counted(count: int32): int32 {
    let seen: Map<int32, int32> = new Map<int32, int32>();
    for (let i: int32 = 0; i < count; i += 1) {
        const key = i % 1009;
        seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    return seen.get(5) ?? 0;
}

export function spread(source: uint8[]): uint8[] {
    return [...source];
}

export function middle(source: uint8[], first: uint32, last: uint32): uint8[] {
    return [1, ...source.slice(first, last), 2];
}

export function transfer(source: owned<uint8[]>): uint8[] {
    return [...move(source)];
}

export function copyWords(source: string[]): string[] {
    return [...source];
}
