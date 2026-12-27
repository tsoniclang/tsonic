class Cell {
  value: int32;
  constructor(value: int32) { this.value = value; }
  static [operators.add](a: Cell, b: uint8): Cell {
    return new Cell(a.value + int32(b));
  }
}
export function run(x: int32): int32 {
  let result: Cell = new Cell(x) + 3;
  return result.value;
}