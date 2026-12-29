import { literal } from "common:pattern";
export function run(t: string): string { return `${/\d/.test(t)}${/[}]/.test(t) ? `${/[`{]/.test(t)}` : "n"}!`; }