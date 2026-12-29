function at(rows, index) {
    if (index >= rows.length) {
        throw new RangeError("list index");
    }
    return rows[index];
}

export function sieve(limit) {
    const marked = [];
    for (let i = 0; i < limit; i++) {
        marked.push(false);
    }
    let found = 0;
    for (let i = 2; i < limit; i++) {
        if (at(marked, i)) {
            continue;
        }
        found++;
        for (let j = (i + i) >>> 0; j < limit; j = (j + i) >>> 0) {
            if (j >= marked.length) {
                throw new RangeError("sieve index");
            }
            marked[j] = true;
        }
    }
    return found;
}

function square(size, first) {
    const rows = [];
    for (let i = 0; i < size; i++) {
        const row = [];
        for (let j = 0; j < size; j++) {
            row.push(first + (((i * j) >>> 0) % 7));
        }
        rows.push(row);
    }
    return rows;
}

function cell(rows, i, j) {
    if (i >= rows.length || j >= rows[i].length) {
        throw new RangeError("matrix index");
    }
    return rows[i][j];
}

export function matrix(size) {
    const left = square(size, 1),
        right = square(size, 2);
    let sum = 0;
    for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) {
            let total = 0;
            for (let k = 0; k < size; k++) {
                total += cell(left, i, k) * cell(right, k, j);
            }
            sum += total;
        }
    }
    return sum;
}

function exchange(rows, a, b) {
    if (a >= rows.length || b >= rows.length) {
        throw new RangeError("exchange index");
    }
    const t = rows[a];
    rows[a] = rows[b];
    rows[b] = t;
}

function sift(rows, parent, count) {
    for (;;) {
        let child = (parent * 2 + 1) >>> 0;
        if (child >= count) {
            return;
        }
        const next = (child + 1) >>> 0;
        if (next < count && at(rows, next) > at(rows, child)) {
            child = next;
        }
        if (at(rows, parent) >= at(rows, child)) {
            return;
        }
        exchange(rows, parent, child);
        parent = child;
    }
}

export function sorted(count) {
    if (!count) {
        throw new RangeError("empty heap");
    }
    const rows = [];
    for (let i = 0; i < count; i++) {
        rows.push(((i * 7919) >>> 0) % 100003);
    }
    for (let at = count >>> 1; at > 0; at--) {
        sift(rows, at - 1, count);
    }
    for (let last = count - 1; last > 0; last--) {
        exchange(rows, 0, last);
        sift(rows, 0, last);
    }
    return at(rows, Math.trunc(count / 3));
}

class Point {
    constructor(x, y) {
        this.x = x;
        this.y = y;
    }

    size() {
        return this.x * this.x + this.y * this.y;
    }
}

export function points(count) {
    const rows = [];
    for (let i = 0; i < count; i++) {
        rows.push(new Point(i % 10, 0.5));
    }
    for (let i = 0; i < rows.length; i++) {
        at(rows, i).y += at(rows, i).x;
    }
    let sum = 0;
    for (const row of rows) {
        sum += row.size();
    }
    return sum;
}

export function words(count, name) {
    const rows = [];
    for (let i = 0; i < count; i++) {
        rows.push(`${name} ${i}`);
    }
    let found = 0;
    for (const row of rows) {
        if (row !== name) {
            found++;
        }
    }
    return found;
}

export function counted(count) {
    const seen = new Map();
    for (let i = 0; i < count; i++) {
        const key = i % 1009;
        seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    return seen.get(5) ?? 0;
}

function rawSieve(limit) {
    const marked = [];
    for (let i = 0; i < limit; i++) {
        marked.push(false);
    }
    let found = 0;
    for (let i = 2; i < limit; i++) {
        if (marked[i]) {
            continue;
        }
        found++;
        for (let j = i + i; j < limit; j += i) {
            marked[j] = true;
        }
    }
    return found;
}

function rawMatrix(size) {
    const left = square(size, 1),
        right = square(size, 2);
    let sum = 0;
    for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) {
            let total = 0;
            for (let k = 0; k < size; k++) {
                total += left[i][k] * right[k][j];
            }
            sum += total;
        }
    }
    return sum;
}

function rawExchange(rows, a, b) {
    const t = rows[a];
    rows[a] = rows[b];
    rows[b] = t;
}

function rawSift(rows, at, count) {
    for (;;) {
        let child = at * 2 + 1;
        if (child >= count) {
            return;
        }
        if (child + 1 < count && rows[child + 1] > rows[child]) {
            child++;
        }
        if (rows[at] >= rows[child]) {
            return;
        }
        rawExchange(rows, at, child);
        at = child;
    }
}

function rawSorted(count) {
    const rows = [];
    for (let i = 0; i < count; i++) {
        rows.push(((i * 7919) >>> 0) % 100003);
    }
    for (let at = count >>> 1; at > 0; at--) {
        rawSift(rows, at - 1, count);
    }
    for (let last = count - 1; last > 0; last--) {
        rawExchange(rows, 0, last);
        rawSift(rows, 0, last);
    }
    return rows[Math.trunc(count / 3)];
}

function rawPoints(count) {
    const rows = [];
    for (let i = 0; i < count; i++) {
        rows.push(new Point(i % 10, 0.5));
    }
    for (let i = 0; i < rows.length; i++) {
        rows[i].y += rows[i].x;
    }
    let sum = 0;
    for (const row of rows) {
        sum += row.size();
    }
    return sum;
}

export const raw = { sieve: rawSieve, matrix: rawMatrix, sorted: rawSorted, points: rawPoints };
