import { Order } from "./collections/order";

function lookup(order: Order, rows: uint32[], key: uint32): uint32 {
    let link = order.first((key % 5) * 1024);
    while (link !== 0) {
        if (rows[link - 1] === key) return link;
        link = order.following(link);
    }
    return 0;
}

function check(order: Order, rows: uint32[], live: uint32[]): void {
    if (order.count() !== live.count) throw new Error("count");
    let link = order.next(0);
    for (const key of live) {
        if (link === 0 || rows[link - 1] !== key || lookup(order, rows, key) !== link) throw new Error("row");
        link = order.next(link);
    }
    if (link !== 0 || lookup(order, rows, 999) !== 0) throw new Error("missing");
}

function position(live: uint32[], key: uint32): uint32 {
    for (let i: uint32 = 0; i < live.count; i += 1) if (live[i] === key) return i;
    return live.count;
}

function checks(): uint32 {
    let order = new Order();
    let rows: uint32[] = [];
    let live: uint32[] = [];
    check(order, rows, live);
    let packed: uint32 = 0;
    for (let i: uint32 = 0; i < 160; i += 1) {
        const key: uint32 = (i * 11) % 31;
        const at = position(live, key);
        const link = lookup(order, rows, key);
        if ((link === 0) !== (at === live.count)) throw new Error("presence");
        if (i === 23 || i === 41 || i === 142) order.reserve(rows, i * 3);
        if (i % 6 === 0 || (i >= 50 && i < 92)) {
            if (link === 0) continue;
            order.unlink(link);
            rows[link - 1] = 999;
            live.remove(at);
            if (order.needsCompaction()) {
                order.compact(rows);
                while (rows.count > order.span()) {
                    if ((rows.pop() ?? 0) !== 999) throw new Error("compaction lost row");
                }
                packed += 1;
                check(order, rows, live);
            }
        } else if (link === 0) {
            const added = order.append((key % 5) * 1024);
            rows.add(key);
            live.add(key);
            if (added !== rows.count) throw new Error("append");
        }
        if (i % 13 === 0) check(order, rows, live);
    }
    check(order, rows, live);
    order.clear(rows);
    if (order.count() !== 0 || order.span() !== 0 || rows.count !== 0) throw new Error("detach");
    rows.add(0);
    if (order.append(0) !== 1 || lookup(order, rows, 0) !== 1) throw new Error("reuse");
    if (packed < 2) throw new Error("no compaction");
    return packed;
}

const verified = comptime(checks());
export function main(): void {
    if (checks() !== verified) throw new Error("ordered index differs");
}
