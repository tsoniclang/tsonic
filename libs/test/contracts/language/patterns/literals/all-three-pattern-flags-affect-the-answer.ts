import { literal } from "common:pattern";
export function run(t: string): boolean { return /^a.b$/ims.test(t); }