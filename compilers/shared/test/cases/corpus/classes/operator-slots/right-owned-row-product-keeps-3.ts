class Row {
    left:int32;
    right:int32;
    constructor(left:int32,right:int32){this.left=left;this.right=right;}
}class Column {
    left:int32;
    right:int32;
    constructor(left:int32,right:int32){this.left=left;this.right=right;}
public static [operators.multiply](a:Row,b:Column):int32 {
    return a.left*b.left+a.right*b.right;
}}export function main():void{Column.multiply(new Row(1,2),new Column(3,4));}