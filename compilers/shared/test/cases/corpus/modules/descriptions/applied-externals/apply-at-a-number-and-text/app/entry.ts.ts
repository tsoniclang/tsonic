import { same } from "./native.ts";
export function run(): string {
    const n = same<int32>(17);
    return same<string>("count=") + `${n}`;
}