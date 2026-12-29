interface Shape{area():int32;}
class UnitSquare implements Shape{area():int32{return 1;}}
class Tile implements Shape{area():int32{return 4;}}
function measure<T extends Shape>(s:T):int32{return s.area();}
function read(s:Shape):int32{return s.area();}
function pick(large:boolean):Shape{if(large)return new Tile();return new UnitSquare();}
const large=comptime(read(pick(true)));
export function direct():int32{return measure(new Tile())*10+measure(new UnitSquare());}
export function value(wide:boolean):int32{return measure<Shape>(pick(wide))*10+read(pick(wide));}
export function constant():int32{return large;}