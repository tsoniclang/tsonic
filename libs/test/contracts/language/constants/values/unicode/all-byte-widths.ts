import { toBytes } from "common:text";
function compute(): string {
    let text = "";
    for (const b of "Aé€😀".toBytes()) {
        if (text !== "") text += " ";
        text += `${b}`;
    }
    return text;
}
const result = compute();
export function run(): string { return result; }