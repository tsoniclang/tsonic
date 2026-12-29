import { later } from "g";
export function f(): string {
    let g: () => string = () => "";
    { const a: string[] = []; g = later(() => { use(a); }); }
    return g();
}
function use(a: string[]): void {}