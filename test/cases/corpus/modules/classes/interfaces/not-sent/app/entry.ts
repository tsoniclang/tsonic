import { Deque } from "lib";
function send<T extends Send>(x: T): void { }
export function run(d: Deque<() => void>): void { send(d); }