import { comptime, where } from "lang:comptime";
function truth(value: boolean): boolean { return value; }
type Truth = boolean & where<truth, _>;
export function run(): boolean { return boolean(Truth(true)); }
