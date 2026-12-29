import { RegExp, literal } from "common:pattern";
export function run(t: string): boolean { return new RegExp().test(t); }