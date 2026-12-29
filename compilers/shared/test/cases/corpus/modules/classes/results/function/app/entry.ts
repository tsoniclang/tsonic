import { S } from "g";
export function f(s: S): () => string { return s.get(); }