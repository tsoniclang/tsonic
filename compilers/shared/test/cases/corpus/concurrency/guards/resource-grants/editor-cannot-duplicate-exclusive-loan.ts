

class Editor {
    current: mut<int32, x>;
    constructor(x: mut<int32>) { this.current = x; }
}
function use(x:mut<int32>):void { let e = new Editor(x); e.clone(); }export function main(): void {}