function bump(n: mut<int32>): int32 {
    n += 1;
    return n;
}

export function run(): string {
    let n: int32 = 1;
    return `${n}${bump(n)}${n}${bump(n)}`;
}

export function nested(): string {
    let n: int32 = 1;
    return `start:${bump(n) + 10}:${n}:${bump(n)}:end`;
}

export function joined(): string {
    let n: int32 = 1;
    return "a" + `${bump(n)}${n}${bump(n)}` + "z";
}

function touch(n: mut<int32>, value: string): borrow<string, value> {
    n += 1;
    return value;
}

export function lent(): string {
    let n: int32 = 1;
    const t = "x";
    return `${n}${touch(n, t)}${n}`;
}

export function lentBeforeSave(): string {
    let n: int32 = 1;
    const t = "x";
    return `${n}${touch(n, t)}${n}${touch(n, t)}`;
}

function pack(left: int32, value: string, right: int32): string {
    return `${left}${value}${right}`;
}

export function lentArgument(): string {
    let n: int32 = 1;
    const t = "x";
    return pack(n, touch(n, t), n);
}
