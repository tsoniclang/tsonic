import { Deque } from "lib";
function send<T extends Sendable>(x: T): void { }
export function run(d: Deque<() => void>): void { send(d); }