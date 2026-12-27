export function run(piece: string): string {
    let text = piece + piece + piece;
    const old = text;
    text += "!";
    return old + "/" + text;
}