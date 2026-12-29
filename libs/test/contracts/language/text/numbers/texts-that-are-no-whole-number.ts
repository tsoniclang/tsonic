import { parseInt32 } from "common:text";
export function run(text: string): boolean { return parseInt32(text) === null; }