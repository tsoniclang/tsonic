import { comptime } from "lang:comptime";
import { Matrix } from "./matrix.ts";

export function product<M extends comptime<uint32>, K extends comptime<uint32>, N extends comptime<uint32>>(
    left: Matrix<M, K>,
    right: Matrix<K, N>,
): Matrix<M, N> {
    // This two-row witness supplies each row. Only the scalar cells have
    // implicit zero values. Specialization also checks M against this count.
    let cells: float32[M][N] = [new float32[N](), new float32[N]()];
    for (let i: uint32 = 0; i < M; i += 1) {
        for (let j: uint32 = 0; j < N; j += 1) {
            for (let k: uint32 = 0; k < K; k += 1) {
                cells[i][j] += left.cells[i][k] * right.cells[k][j];
            }
        }
    }
    return new Matrix<M, N>(move(cells));
}
