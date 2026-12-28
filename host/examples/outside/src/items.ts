export type Item = {
    label: string,
    payload: uint8[],
    limits: int64[2],
    enabled: boolean | null
};

export function transfer(items: owned<Item[]>): Item[] {
    return move(items);
}

export function first(item: Item): string {
    return item.label;
}

export function selected(values: Slice<boolean>): uint32[] {
    let matches: uint32[] = [];
    for (let i: uint32 = 0; i < values.count; i += 1) {
        if (values[i]) matches.add(i);
    }
    return move(matches);
}

export function limits(values: int64[2]): int64[2] {
    return [values[0], values[1]];
}

export function requireName(name: string): string {
    if (name === "") throw new Error("Missing item name");
    return name;
}
