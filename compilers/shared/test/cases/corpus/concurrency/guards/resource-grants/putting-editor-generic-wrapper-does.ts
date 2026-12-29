

class Editor {
    current: mut<int32, x>;
    constructor(x: mut<int32>) { this.current = x; }
}

    class Box<T> { item:T; constructor(x:owned<T>) { this.item=move(x); } }
    function leak(x:mut<int32>):Box<Editor> { let y = 0; return new Box<Editor>(new Editor(y)); }export function main(): void {}