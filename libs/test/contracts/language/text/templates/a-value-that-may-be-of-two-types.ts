import { byteCount, trim } from "common:text";
export function run(value: string): string { return `${value.trim()}|${value.byteCount() + 1}`; }