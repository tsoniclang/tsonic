import { RegExp, literal } from "common:pattern";
const p: RegExp | null = /a/;
const answer: boolean = is<RegExp>(p);
export function run(): boolean { return answer; }