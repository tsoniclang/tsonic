const tail: string = "!";
export function run(piece: string): string {
    let s = "";
    s += piece;
    s = s + piece;
    s = s + piece + tail;
    s = `${s}/${piece}/${tail}`;
    return s;
}