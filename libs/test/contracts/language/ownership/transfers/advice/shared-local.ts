import { Arc } from "common:arc";
export function f(): Arc<int32[]> { const list: int32[] = [1]; const all = new Arc<int32[]>(move(list)); return all; }