import { Add, Copy } from "lang:capabilities";
type Num = Add & Copy;
class Row {
    value: Num;
    constructor(value: Num) {
        this.value = value;
    }
}
