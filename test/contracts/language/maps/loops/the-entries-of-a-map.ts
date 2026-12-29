import { Map } from "common:collections";
export function run(): string {
    let ages = new Map<string, int32>();
    ages.set("c", 3);
    ages.set("a", 1);
    ages.set("b", 2);
    ages.set("c", 4);
    ages.remove("a");
    ages.set("a", 5);
    let text = "";
    for (const entry of ages) text += `${entry.key}${entry.value} `;
    return text;
}