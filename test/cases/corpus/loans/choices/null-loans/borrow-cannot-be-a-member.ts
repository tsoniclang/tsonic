class Item{n:int32;constructor(n:int32){this.n=n;}}
function f(x:mut<Item>):borrow<Item>|null{return null;}