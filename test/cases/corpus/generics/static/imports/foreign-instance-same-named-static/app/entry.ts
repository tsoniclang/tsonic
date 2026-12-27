import { width as alias } from "./relay.js"; const named=pick<alias>(); const literal=pick<4>(); function pick<N extends comptime<uint32>>():uint32{return N;}export function main(): void {}
export function readNamed():uint32{return named;}
export function readLiteral():uint32{return literal;}