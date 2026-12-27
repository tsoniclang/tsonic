import { take } from "files";
export function run(): void { take<() => void>(() => { }); }