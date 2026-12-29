class Matrix<RowExtent extends comptime<uint32>, ColumnExtent extends comptime<uint32>> {
    static [operators.multiply]<LeftRows extends comptime<uint32>, SharedColumns extends comptime<uint32>, RightColumns extends comptime<uint32>>(
        left: Matrix<LeftRows, SharedColumns>,
        right: Matrix<SharedColumns, RightColumns>
    ): Matrix<LeftRows, RightColumns> {
        return new Matrix<LeftRows, RightColumns>();
    }
}function combineSame<FirstExtent extends comptime<uint32>, SecondExtent extends comptime<uint32>>(
        left: Matrix<FirstExtent, SecondExtent>,
        right: Matrix<FirstExtent, SecondExtent>
    ): Matrix<FirstExtent, SecondExtent> {
        return left * right;
    }export function main(): void {}