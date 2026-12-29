class Item{n:int32;constructor(n:int32){this.n=n;}}
function f(x:Item):borrow<Item|null,x>{return new Item(9);}