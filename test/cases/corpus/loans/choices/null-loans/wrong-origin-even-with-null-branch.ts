class Item{n:int32;constructor(n:int32){this.n=n;}}
function f(a:Item,b:Item,flag:boolean):borrow<Item|null,a>{if(flag)return null;return b;}