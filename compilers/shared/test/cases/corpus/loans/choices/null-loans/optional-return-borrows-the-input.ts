class Item{n:int32;constructor(n:int32){this.n=n;}}
export function run(x:Item,flag:boolean):borrow<Item|null,x>{if(flag)return null;return x;}
