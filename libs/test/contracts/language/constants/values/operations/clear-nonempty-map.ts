import { Map } from "common:collections";
function work(): string {
    let m = new Map<string, int32>();
    m.set("a", 1);
    m.set("b", 2);
    m.set("c", 3);
    const gone = m.remove("b");
    let prior = "";
    for (const item of m) prior += item.key;
    m.clear();
    if (m.len() !== 0 || m.containsKey("a") || m.containsKey("c")) return "old entry";
    m.set("c", 4);
    m.set("a", 5);
    let text = `${prior}:${gone ?? 0}:${m.len()}`;
    for (const item of m) text += ` ${item.key}${item.value}`;
    return text;
}
const answer: string = work();
export function run(): string { return answer; }
export function direct(): string { return work(); }