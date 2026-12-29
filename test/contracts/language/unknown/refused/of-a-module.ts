import { Unknown } from "common:interop";
const x = Unknown.from(1);
export function f(): boolean { return x.isAbsent(); }