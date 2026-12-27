import { type Each, Ec } from "lib";
function all<E extends Each>(e: E): void { e.each(() => { }); }
export function run(): void { all(new Ec()); }