import { trim } from "common:text";
import { later } from "g";
export function f(a: string): () => string { const b = a.trim(); return later(b); }