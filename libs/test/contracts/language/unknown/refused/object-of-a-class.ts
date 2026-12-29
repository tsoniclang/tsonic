import { Unknown } from "common:interop";
class A { x: int32; constructor() { this.x = 1; } }
export function f(): Unknown { return Unknown.from(new A()); }