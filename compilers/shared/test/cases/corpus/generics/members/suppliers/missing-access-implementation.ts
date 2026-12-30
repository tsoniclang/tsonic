import { operators } from "lang:arithmetic";
interface Readable<T> {
    [operators.index](n: uint32): borrow<T, this>;
}
class Missing implements Readable<int32> {}
