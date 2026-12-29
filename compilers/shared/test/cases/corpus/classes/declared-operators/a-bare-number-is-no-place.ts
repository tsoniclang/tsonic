class Cell { static [operators.add](a: Cell, b: Cell): Cell { return new Cell(); } }
function f(): void { let cell = new Cell(); 0 += cell; }