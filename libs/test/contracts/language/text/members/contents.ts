import { contains, endsWith, startsWith } from "common:text";
export function run(a: string, b: string): string { return `${a.contains(b)} ${a.startsWith(b)} ${a.endsWith(b)}`; }