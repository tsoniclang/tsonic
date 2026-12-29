import { join, slice } from "common:text";
export function run(): string {
    let a: string[] = ["a", "b", "c"];
    const view = a.slice(1);
    a = [...a, ...view]; a = [...a, ...a.slice(2, 4)]; a = [...a, ...a];
    return a.join("");
}