export type Item = {
    label: string;
    payload: uint8[];
    limits: int64[2];
    enabled: boolean | null;
};

export function transfer(items: owned<Item[]>): Item[] {
    return move(items);
}

export function first(item: Item): string {
    return item.label;
}

export function selected(values: Slice<boolean>): uint32[] {
    let matches: uint32[] = [];
    for (let i: uint32 = 0; i < values.len(); i += 1) {
        if (values[i]) {
            matches.push(i);
        }
    }
    return move(matches);
}

export function limits(values: int64[2]): int64[2] {
    return [values[0], values[1]];
}

export function requireName(name: string): string {
    if (name === "") {
        throw new Error("Missing item name");
    }
    return name;
}

export type Field = string | int32 | null;
export type Flag = boolean | int64 | null;
export type Selection = { field: Field; flags: Flag[] };

export function passField(value: owned<Field>): Field {
    return move(value);
}

export function passFlag(value: owned<Flag>): Flag {
    return move(value);
}

export function passSelection(value: owned<Selection>): Selection {
    return move(value);
}
