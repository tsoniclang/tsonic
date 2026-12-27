class Cell { static [operators.multiply](a: Cell, b: Cell): Cell { return new Cell(); } }
function f(): void { let cell = new Cell(); let n: int32 = 0; n *= cell; }