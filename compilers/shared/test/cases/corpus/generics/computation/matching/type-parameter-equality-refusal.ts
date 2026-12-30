type Only<Value extends int32> = Value;
type Broken = Only<int16>;
export function run(): int32 {
    return 0;
}
