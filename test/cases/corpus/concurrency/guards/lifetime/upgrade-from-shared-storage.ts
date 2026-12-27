export function run(): int32 {
    const value = new Shared<int32>(17);
    const weak = value.weak();
    const held = weak.upgrade();
    if (held === null) return 0;
    return held.value + value.value;
}