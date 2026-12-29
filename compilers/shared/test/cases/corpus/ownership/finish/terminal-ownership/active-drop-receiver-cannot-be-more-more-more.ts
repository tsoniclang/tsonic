
            class Item {
                n: int32;
                constructor() { this.n = 1; }
                @drop release(this: mut<Item>): void { let callback = (): void => { reset(this); }; callback(); }
            }
            function reborrow(x: mut<Item>): mut<Item> { return x; }
            function reset(x: mut<Item>): void { x = new Item(); }
        export function main(): void {}