import { literal } from "common:pattern";
export function run(text: string): string {
    for (const m of /a+/.findAll(text)) return m.text();
    return "none";
}