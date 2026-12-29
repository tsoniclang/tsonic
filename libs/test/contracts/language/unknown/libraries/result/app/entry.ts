import { get } from "./files";
export function f(): string | null { const v = get("title"); return v.asString(); }