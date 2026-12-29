class Left{static [operators.add](a:Left,b:Right):int32{return 1;}}
class Right{static [operators.add](a:Right,b:Left):int32{return 2;}}
export function run():int32{return (new Left()+new Right())*10+(new Right()+new Left());}