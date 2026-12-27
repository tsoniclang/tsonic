class Cell{static [operators.add](a:Cell,b:uint8):int32{return int32(b);}static [operators.add](a:Cell,b:boolean):int32{return -1;}static [operators.add](a:int8,b:Cell):int32{return int32(a);}}
export function right():int32{return new Cell()+255;}
export function left():int32{return (-128)+new Cell();}
export function truth():int32{return new Cell()+true;}