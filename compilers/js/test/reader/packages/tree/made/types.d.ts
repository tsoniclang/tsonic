export interface Node { value: number; children: Node[]; parent?: Node | undefined }
export interface Walk { enter?: (node: Node) => boolean | void; order: "before" | "after" }
