class Item{n:int32;constructor(n:int32){this.n=n;}}
export function run():int32{const p:borrow<Item|null>=null;return p===null?3:p.n;}