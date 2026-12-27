function f(item:uint64|null):int32 {
    const value = item ?? (9007199254740993 + 1);
    if (value === 9007199254740993) return 1;
    if (value === 9007199254740994) return 2;
    return 0;
}
export function run(useFallback:boolean):int32 {
    if (useFallback) return f(null);
    return f(9007199254740993);
}