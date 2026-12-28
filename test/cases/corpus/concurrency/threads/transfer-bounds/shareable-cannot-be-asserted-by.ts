import { Shareable } from "lang:capabilities";
class View implements Shareable {
    n:borrow<int32,x>;
    constructor(x:int32) { this.n=x; }
}
export function main():void {}
