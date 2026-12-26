import { Fields } from "@command/settings/fields";

export function configure(own: mut<Fields>): string | null {
    const project = own.text("project");
    if (project === null) return null;
    return project.text;
}
