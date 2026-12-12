export const interfaceSource = `interface Cell {
  get value(): boolean;
  set value(input: boolean);
  get peer(): boolean;
  set peer(input: boolean);
}`;

export const accesses = [
  ["read", "export function use(cell: Cell): boolean { return cell.value; }"],
  ["write", "export function use(cell: Cell, input: boolean): void { cell.value = input; }"],
  ["read-write", "export function use(cell: Cell, input: boolean): void { cell.value ||= input; }"],
];
