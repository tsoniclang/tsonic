import { record as note, notes } from "./boundary";
class Token {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop release(this: mut<Token>): void { note(this.id); }
}
function fail(d: int32): int32 { return 1 / d; }
function update(x:mut<int32>):void { x += 1; }
class Numbered {
    id:int32;
    constructor() { this.id=40; }
    @drop close(this:mut<Numbered>):void {
        update(this.id);
        const other = new Token(42);
        note(this.id);
    }
}
export function finish():void { const n=new Numbered(); }
export function events(): int32[] { return notes(); }