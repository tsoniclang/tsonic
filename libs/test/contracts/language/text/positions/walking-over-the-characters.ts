import { code as textCode, next, Position, start } from "common:text";
export function run(text: string): string {
    let at: Position | null = text.start();
    let codes = "";
    while (at !== null) {
        const code = text.textCode(at);
        if (code !== null) codes += `${code} `;
        at = text.next(at);
    }
    return codes;
}
