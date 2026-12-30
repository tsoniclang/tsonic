class Item{n:int32;constructor(n:int32){this.n=n;}}
export function run(x:Item,flag:boolean):borrow<Item|null,x>{let local:Item|null=flag?new Item(9):null;return local;}
