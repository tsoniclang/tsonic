import { RegExp, literal } from "common:pattern";
const x = new RegExp("a");
export function run(t: string): boolean { return x.test(t); }