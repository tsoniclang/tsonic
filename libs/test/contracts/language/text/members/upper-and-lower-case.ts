import { toLowercase, toUppercase } from "common:text";
export function run(text: string): string { return text.toUppercase() + " " + text.toLowercase(); }