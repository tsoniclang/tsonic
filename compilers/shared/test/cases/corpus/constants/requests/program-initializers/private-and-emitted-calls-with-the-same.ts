function matches<T>(): boolean { return comptime(is<T>(1)); }
function outer<T>(): boolean { return comptime(matches<T>()); }
const a = outer<int32>();
const b = outer<string>();
const c = outer<int32>();
export function run(): boolean {
    return a && !b && c && outer<int32>() && !outer<string>();
}