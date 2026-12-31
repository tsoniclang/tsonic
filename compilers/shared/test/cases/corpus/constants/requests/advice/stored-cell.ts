import { UnsafeCell, enclose } from "lang:cell";
class Box {
    private readonly n: UnsafeCell<uint32>;
    constructor() { this.n = enclose<uint32>(0); }
}
export const box = new Box();
