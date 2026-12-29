import { tied } from "tied";
interface Run { run(k: () => void): void; }
class B { constructor() {} m<U extends Run & Send>(u: U): void { tied(); u.run((): void => {}); } }
function send<T extends Send>(t: T): void {}
export function f(own: B): void { send(own); }