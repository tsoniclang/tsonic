class Cell {
  flag: boolean;
  constructor(flag: boolean) { this.flag = flag; }
  static [operators.add](value: Cell, part: int32): boolean { return value.flag; }
  static [operators.add](value: Cell, part: uint8): uint8 { return part; }
}
export function run(flag: boolean): boolean {
  let cell: Cell = new Cell(flag);
  return cell + (1 + 2);
}