interface Drawable { draw(): int32; }
interface Resizable { resize(this: mut<this>, size: int32): void; }
class Panel implements Drawable, Resizable {
    size: int32;
    constructor() { this.size = 0; }
    draw(): int32 { return this.size; }
    resize(this: mut<Panel>, size: int32): void { this.size = size; }
}
function show<T extends Drawable & Resizable>(item: mut<T>): int32 {
    item.resize(4);
    return item.draw();
}
export function run(): int32 { let panel = new Panel(); return show(panel); }