import { matches } from "./bridge";
function is(value: boolean): boolean { return !value; }
export function run(): boolean { return is(false) && !(matches)<int64>(3); }