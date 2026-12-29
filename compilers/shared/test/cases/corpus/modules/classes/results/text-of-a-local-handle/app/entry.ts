import { S, open } from "g";
export function f(): string { const s = open(); return s.get<string>(); }