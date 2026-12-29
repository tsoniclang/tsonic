function g<T>(a: T): int32 {
    return 2;
}

function f<T>(x: T | boolean): int32 {
    if (is<boolean>(x)) return 1;
    return g(x);
}

export function run(x: int32 | string | boolean): int32 {
    return f<int32 | string>(x);
}

export function exercise(): int32 {
    return run(true) * 100 + run("s") * 10 + run(4);
}
