import { join, split } from "common:text";
const result = ";a;;b;".split(";").join("/");
export function run(): string { return result; }