interface Show<U>{show(input:U):int32;}
class Row<U>implements Show<U>{show(value:U):int32{return 1;}}
class Other implements Show<boolean>{show(value:boolean):int32{return 2;}}
class View<T extends Show<U>,U>{render(item:T,argument:U):int32{return item.show(argument);}}
export function run():int32{return new View<Row<string>,string>().render(new Row<string>(),"input")*10+new View<Other,boolean>().render(new Other(),true);}