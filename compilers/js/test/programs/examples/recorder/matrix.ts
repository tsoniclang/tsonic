import { operators } from "lang:arithmetic";
import { comptime } from "lang:comptime";
import { product } from "./product.ts";

export class Matrix<R extends comptime<uint32>, C extends comptime<uint32>> {
    cells: float32[R][C];

    constructor(cells: owned<float32[R][C]>) {
        this.cells = move(cells);
    }

    static [operators.multiply]<M extends comptime<uint32>, K extends comptime<uint32>, N extends comptime<uint32>>(
        left: Matrix<M, K>,
        right: Matrix<K, N>,
    ): Matrix<M, N> {
        return product<M, K, N>(left, right);
    }
}
