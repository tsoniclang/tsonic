import { replaceAll } from "common:text";
export function run(a: string): string { return a.replaceAll("a", "b").replaceAll(/b/, "c").replaceAll(/c/, (m) => "d"); }