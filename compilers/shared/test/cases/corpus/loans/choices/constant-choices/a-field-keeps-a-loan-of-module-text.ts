const text: string = "a module text longer than a short string";
class View {
    text: borrow<string>;
    constructor(text: string) { this.text = text; }
}
export function run(tail: string): string { const v = new View(text); return v.text + tail; }