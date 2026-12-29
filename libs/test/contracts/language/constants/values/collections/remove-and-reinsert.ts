import { Map } from "common:collections";
function compute(): boolean {
    let values = new Map<string, int32>();
    if (values.remove("x") !== null) return false;
    values.set("x", 1);
    const old = values.remove("x");
    if (old === null || old !== 1 || values.len() !== 0) return false;
    values.set("x", 2);
    return values.len() === 1 && values["x"] === 2;
}
const result = compute();
export function run(): boolean { return result; }