import { replaceAll } from "common:text";
const n: string = "a b".replaceAll(" ", "_");
export function run(): string { return n.clone(); }