function build<T extends ImplicitlyCopyable>(): (value: T) => T { return value => value; }
export function run(): int32 {
    const number = build<int32>();
    const truth = build<boolean>();
    return truth(true) ? number(22) : 0;
}