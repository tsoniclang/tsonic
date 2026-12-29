import { Arc } from "common:arc";
class Matrix<RowExtent extends comptime<uint32>, ColumnExtent extends comptime<uint32>> {
    static [operators.multiply]<LeftRows extends comptime<uint32>, SharedColumns extends comptime<uint32>, RightColumns extends comptime<uint32>>(
        left: Matrix<LeftRows, SharedColumns>,
        right: Matrix<SharedColumns, RightColumns>
    ): Matrix<LeftRows, RightColumns> {
        return new Matrix<LeftRows, RightColumns>();
    }
}function multiplyMatched<Rows extends comptime<uint32>, Arc extends comptime<uint32>, Columns extends comptime<uint32>>(
    left: Matrix<Rows, Arc>,
    right: Matrix<Arc, Columns>
): Matrix<Rows, Columns> {
    return left * right;
}export function main(): void {
    new Matrix<2, 3>() * new Matrix<3, 4>();
    multiplyMatched(new Matrix<5, 6>(), new Matrix<6, 7>());
    multiplyMatched(new Matrix<8, 9>(), new Matrix<9, 10>());
}