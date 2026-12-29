import { clone as duplicate } from "lang:ownership";
class P implements Clone { n: int32; constructor() { this.n = 1; const a: P = this.duplicate(); } clone(): P { return new P(); } }
export function f(): void { new P(); }