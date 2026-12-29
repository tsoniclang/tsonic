import { literal } from "common:pattern";
const x = /a/.test("a");
export function run(t: string): boolean { return x; }