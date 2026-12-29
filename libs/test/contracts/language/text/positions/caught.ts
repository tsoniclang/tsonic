import { slice, start } from "common:text";
export function run(a: string, b: string): string { try { return a.slice(b.start()); } catch (error) { return error.message; } }