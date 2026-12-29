import { Stats } from "files";
export function f(s: Stats): void { s.put("a"); s.put(1, true); }