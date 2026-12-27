class Cell { static [operators.divide](a: Cell, b: Cell): Cell { return new Cell(); } }
function f(): void { let cell = new Cell(); (0) /= cell; }