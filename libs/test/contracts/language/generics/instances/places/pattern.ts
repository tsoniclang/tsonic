import { literal } from "common:pattern";
function matches<T>(t: T, x: string): boolean {
    if (!is<string>(t)) return false;
    return /^ok$/i.test(x);
}
export function run(): boolean {
    return matches<string>("s", "Ok") && !matches<string>("s", "okay") && !matches<int32>(3, "Ok");
}