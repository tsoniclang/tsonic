import { List } from "lib";
export function run(): string { const l = new List<List<string>>(); l.add(new List<string>()); return l.item(0).item(0); }