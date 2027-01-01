import { code as textCode, previous, Position, end } from "common:text";
export function run(text: string): string {
    let at: Position | null = text.end();
    let codes = "";
    while (at !== null) {
        at = text.previous(at);
        if (at !== null) {
            const code = text.textCode(at);
            if (code !== null) codes += `${code} `;
        }
    }
    return codes;
}
