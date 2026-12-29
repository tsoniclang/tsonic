import { Order } from "./collections/order";

function check(order: Order<uint32, uint32>, live: uint32[]): void {
    if (order.len() !== live.len()) {
        throw new Error("count");
    }
    let link = order.first();
    for (const key of live) {
        if (link === 0 || order.require(key) !== link) {
            throw new Error("lookup");
        }
        const row = order.row(link);
        if (row.key !== key || row.value !== key + 1) {
            throw new Error("row");
        }
        link = order.next(link);
    }
    if (link !== 0 || order.find(999) !== null) {
        throw new Error("missing");
    }
}

function position(live: uint32[], key: uint32): uint32 {
    for (let i: uint32 = 0; i < live.len(); i += 1) {
        if (live[i] === key) {
            return i;
        }
    }
    return live.len();
}

function checks(): uint32 {
    let order = new Order<uint32, uint32>();
    let live: uint32[] = [];
    check(order, live);
    let reused: uint32 = 0;
    let holes: uint32[] = [];
    for (let i: uint32 = 0; i < 160; i += 1) {
        const key: uint32 = (i * 11) % 31;
        const at = position(live, key);
        const link = order.find(key);
        if ((link === null) !== (at === live.len())) {
            throw new Error("presence");
        }
        if (i === 23 || i === 41 || i === 142) {
            order.reserve(i * 3 - live.len());
        }
        if (i % 6 === 0 || (i >= 50 && i < 92)) {
            if (link === null) {
                continue;
            }
            if (order.remove(key) !== key + 1) {
                throw new Error("missing value");
            }
            holes.push(link);
            live.remove(at);
            check(order, live);
        } else if (link === null) {
            order.set(key, key + 1);
            live.push(key);
            const hole = holes.pop();
            if (hole !== null) {
                if (order.require(key) !== hole) {
                    throw new Error("vacancy lost");
                }
                reused += 1;
            }
        }
        if (i % 13 === 0) {
            check(order, live);
        }
    }
    check(order, live);
    order.clear();
    if (order.len() !== 0 || order.first() !== 0) {
        throw new Error("detach");
    }
    order.set(0, 1);
    if (order.require(0) !== 1) {
        throw new Error("reuse");
    }
    if (reused < 2) {
        throw new Error("no reuse");
    }
    return reused;
}

const verified = comptime(checks());
export function main(): void {
    if (checks() !== verified) {
        throw new Error("ordered index differs");
    }
}
