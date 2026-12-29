import { byteCount } from "common:text";
function reader(a: string): () => uint32 { return () => a.byteCount(); } function f(a: string, b: string) { return reader(a); }