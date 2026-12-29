import { Conn, Deque } from "lib";
export function run(d: Deque<Conn>): uint32 { return d.count(); }