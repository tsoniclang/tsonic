function next(value:mut<int32>):int32 {
    value += 1;
    return value;
}
export function run():int32 {
    let calls = 0;
    if (is<float64>(next(calls))) return calls;
    return -calls;
}
const observed = run();export function main(): void {}
export function readObserved():int32{return observed;}