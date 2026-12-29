

    class Item {
        n:int32;
        constructor(n:int32) { this.n=n; }
        @drop drop(this:mut<Item>):void { const x=1/this.n; }
    }export function main(): void {}