

class Editor {
    current: mut<int32, x>;
    constructor(x: mut<int32>) { this.current = x; }
}

    function f(m:Mutex<int32>, out:mut<Editor>):void {
        using a=m.lock();
        out = new Editor(a.value);
    }export function main(): void {}