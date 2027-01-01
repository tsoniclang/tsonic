import { Position, slice, start } from "common:text";
const first: Position = "abc".start();
export function run(text: string): string { return text.slice(first); }
