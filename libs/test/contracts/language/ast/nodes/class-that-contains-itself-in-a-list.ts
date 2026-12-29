import { ClassType, FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
class Menu { title: string; children: Menu[]; constructor(title: string, children: owned<Menu[]>) { this.title = title; this.children = move(children); } }
function again(list: TypeAst, menu: TypeAst): boolean {
    if (!is<ListType>(list) || !is<ClassType>(menu)) return false;
    const children = ast(menu.fields[1].type);
    return is<ListType>(children) && children.element.same(list.element) && !children.element.same(menu.fields[0].type);
}
const answer: boolean = comptime(again(ast<Menu[]>(), ast<Menu>()));
export function run(): boolean { return answer; }