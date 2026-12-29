import { Map } from "common:collections";
type Tree = null | Map<string, Tree>;
export function run(all: Tree): boolean { return all === null; }