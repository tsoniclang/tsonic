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
