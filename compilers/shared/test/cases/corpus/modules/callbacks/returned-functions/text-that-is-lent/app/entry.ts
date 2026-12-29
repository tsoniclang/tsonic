import { later } from "g";
export function f(a: string): () => string { return later(a); }