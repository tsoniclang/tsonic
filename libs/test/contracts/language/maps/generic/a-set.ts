import { Set } from "common:collections";
function drop(all: mut<Set<string>>): boolean { return all.remove("a"); }
export function run(all: mut<Set<string>>): boolean { return drop(all); }