export function run(piece: string): string {
    let text = "a";
    let extend = (): void => { text += piece; };
    extend(); extend(); return text;
}