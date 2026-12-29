import { Map } from "common:collections";
export function run(): boolean {
    const values = new Map<string, never>();
    return values.get("missing") === null;
}