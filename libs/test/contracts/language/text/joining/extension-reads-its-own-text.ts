import { slice, start } from "common:text";
export function run(piece: string): string {
    let text = piece;
    text += text;
    text = text + "-" + text.slice(text.start());
    return text;
}