class Item { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Item>): void { this.n = 0; } }
export function run(): void { let a = new Item(1); let b = new Item(2);  }