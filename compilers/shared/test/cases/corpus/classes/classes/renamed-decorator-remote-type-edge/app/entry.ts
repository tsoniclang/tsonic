import { identity as ref, Peer } from "./classes.js";
import type { Peer as P } from "./classes.js";
@ref export class Box<T> {}
export @r\u0065f class Other {}
type A = Box<P>;
type B = Box<Peer>;
function same(left: A, right: B): boolean { return left === right; }
export function run(flag: boolean): boolean {
    const box = new Box<Peer>();
    const alias: borrow<A> = box;
    if (flag) return same(alias, box);
    return same(alias, new Box<Peer>());
}