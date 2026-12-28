export function sortedOrder(names: string[]): uint32[] {
    let order: uint32[] = [];
    for (let i: uint32 = 0; i < names.count; i += 1) order.add(i);
    for (let i: uint32 = 1; i < order.count; i += 1) {
        const current = order[i];
        let at = i;
        while (at > 0 && names[order[at - 1]].compare(names[current]) > 0) {
            order[at] = order[at - 1];
            at -= 1;
        }
        order[at] = current;
    }
    return move(order);
}
