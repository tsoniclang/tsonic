class Matrix<RowExtent extends comptime<uint32>, ColumnExtent extends comptime<uint32>> {
    static [operators.multiply]<LeftRows extends comptime<uint32>, SharedColumns extends comptime<uint32>, RightColumns extends comptime<uint32>>(
        left: Matrix<LeftRows, SharedColumns>,
        right: Matrix<SharedColumns, RightColumns>
    ): Matrix<LeftRows, RightColumns> {
        return new Matrix<LeftRows, RightColumns>();
    }
}export function main(): void {
        new Matrix<2, 3>() * new Matrix<2, 4>();
    }