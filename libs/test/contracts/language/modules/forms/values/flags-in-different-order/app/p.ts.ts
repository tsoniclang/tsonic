import { RegExp, literal } from "common:pattern";
export const p: RegExp = /a/smi; export function run(): boolean { return p.test("A"); }