import { Deque } from "lib";
export function run(): uint32 { let d = new Deque<int32>(); d.push(1); return d.count(); }