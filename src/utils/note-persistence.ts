import { type Node, type Edge } from "@xyflow/react";

export interface NoteData {
    id: string;
    content: string;
    x: number;
    y: number;
    linkedModel?: string;
}

export interface GroupData {
    id: string;
    label: string;
    x: number;
    y: number;
    width: number;
    height: number;
    children?: string[];
}

export const parseNotesFromSchema = (schema: string): { notes: NoteData[], groups: GroupData[] } => {
    const notes: NoteData[] = [];
    const groups: GroupData[] = [];

    // Parse Global Notes
    // //////////////////////////////////////
    // // NOTE : <content> //
    // /////////////////////////////////////
    const globalNoteRegex = /\/{30,}\s*\n\/\/\s*NOTE\s*:\s*(.*?)\s*\/\/\s*\n\/{30,}/g;

    let match;
    globalNoteRegex.lastIndex = 0;

    while ((match = globalNoteRegex.exec(schema)) !== null) {
        if (match[1]) {
            notes.push({
                id: `note-global-${notes.length}-${Date.now()}`,
                content: match[1].trim(),
                x: 0,
                y: 0
            });
        }
    }

    // Parse Connected Notes
    // ///////////@Model::<ModelName>/////////////
    // /// NOTE : <content> ///
    // /////////////////[<x>:<y>]/////////////////
    const connectedNoteRegex = /\/{10,}@Model::(.*?)\/{10,}\s*\n\/\/\/\s*NOTE\s*:\s*(.*?)\s*\/\/\/\s*\n\/{10,}\[(.*?):(.*?)\]\/{10,}/g;

    connectedNoteRegex.lastIndex = 0;
    while ((match = connectedNoteRegex.exec(schema)) !== null) {
        if (match[1] && match[2] && match[3] && match[4]) {
            notes.push({
                id: `note-connected-${notes.length}-${Date.now()}`,
                linkedModel: match[1].trim(),
                content: match[2].trim(),
                x: parseFloat(match[3]),
                y: parseFloat(match[4])
            });
        }
    }

    // Parse Groups
    // //////////////////////////////////////
    // // GROUP : <label> //
    // // [x:y:w:h] //
    // // [child1,child2] // (Optional)
    // /////////////////////////////////////
    // Relaxed regex to handle potential variations
    const groupRegex = /\/{10,}\s*\n\/\/\s*GROUP\s*:\s*(.*?)\s*\/\/\s*\n\/\/\s*\[(.*?):(.*?):(.*?):(.*?)\]\s*(?:\/\/\s*\[(.*?)\]\s*)?(\/\/)?\s*\n\/{10,}/g;

    groupRegex.lastIndex = 0;
    while ((match = groupRegex.exec(schema)) !== null) {
        if (match[1] && match[2] && match[3] && match[4] && match[5]) {
            const children = match[6] ? match[6].split(',').map(s => s.trim()).filter(Boolean) : [];
            groups.push({
                id: `group-${groups.length}-${Date.now()}`,
                label: match[1].trim(),
                x: parseFloat(match[2]),
                y: parseFloat(match[3]),
                width: parseFloat(match[4]),
                height: parseFloat(match[5]),
                children
            });
        }
    }

    return { notes, groups };
};

export const injectNotesToSchema = (schema: string, nodes: Node[], edges: Edge[]): string => {
    // First, remove existing note and group blocks to avoid duplication
    let newSchema = schema
        .replace(/\/{30,}\s*\n\/\/\s*NOTE\s*:\s*.*?\s*\/\/\s*\n\/{30,}\s*/g, '')
        .replace(/\/{10,}@Model::.*?\/{10,}\s*\n\/\/\/\s*NOTE\s*:\s*.*?\s*\/\/\/\s*\n\/{10,}\[.*?\]\/{10,}\s*/g, '')
        // Relaxed replacement regex for groups
        .replace(/\/{10,}\s*\n\/\/\s*GROUP\s*:\s*.*?\s*\/\/\s*\n\/\/\s*\[.*?\]\s*(?:\/\/\s*\[.*?\]\s*)?(\/\/)?\s*\n\/{10,}\s*/g, '');

    // Filter note and group nodes
    const noteNodes = nodes.filter(n => n.type === 'note');
    const groupNodes = nodes.filter(n => n.type === 'group');

    // Separate connected and unconnected notes
    const connectedNotes: { node: Node, model: string }[] = [];
    const globalNotes: Node[] = [];

    noteNodes.forEach(note => {
        const connection = edges.find(e => (e.source === note.id || e.target === note.id));
        let isConnected = false;

        if (connection) {
            // Find the connected model
            const otherId = connection.source === note.id ? connection.target : connection.source;
            const otherNode = nodes.find(n => n.id === otherId);
            if (otherNode && (otherNode.type === 'model' || otherNode.type === 'enum')) {
                connectedNotes.push({ node: note, model: otherNode.data.name as string });
                isConnected = true;
            }
        }

        if (!isConnected) {
            globalNotes.push(note);
        }
    });

    // Inject Global Notes at the top
    let injectedContent = "";

    if (globalNotes.length > 0) {
        const globalNotesString = globalNotes.map(note => {
            const content = (note.data.label as string) || "";
            return `//////////////////////////////////////\n// NOTE : ${content} //\n/////////////////////////////////////`;
        }).join('\n\n');
        injectedContent += globalNotesString + '\n\n';
    }

    // Inject Groups at the top
    if (groupNodes.length > 0) {
        const groupsString = groupNodes.map(group => {
            const label = (group.data.label as string) || "Group";
            const x = Math.round(group.position.x);
            const y = Math.round(group.position.y);
            const w = Math.round(parseFloat(group.style?.width?.toString() || "200"));
            const h = Math.round(parseFloat(group.style?.height?.toString() || "200"));
            
            const children = nodes
                .filter(n => n.parentId === group.id)
                .map(n => n.id)
                .join(',');
            
            const childrenLine = children ? `\n// [${children}] //` : '';

            return `//////////////////////////////////////\n// GROUP : ${label} //\n// [${x}:${y}:${w}:${h}] //${childrenLine}\n/////////////////////////////////////`;
        }).join('\n\n');
        injectedContent += groupsString + '\n\n';
    }

    newSchema = injectedContent + newSchema.trimStart();

    // Inject Connected Notes above models
    connectedNotes.forEach(({ node, model }) => {
        const content = (node.data.label as string) || "";
        const x = Math.round(node.position.x);
        const y = Math.round(node.position.y);
        const noteBlock = `///////////@Model::${model}/////////////\n/// NOTE : ${content} ///\n/////////////////[${x}:${y}]/////////////////`;

        // Find the model definition
        const modelRegex = new RegExp(`(model|enum)\\s+${model}\\s+{`);

        if (modelRegex.test(newSchema)) {
            newSchema = newSchema.replace(modelRegex, `${noteBlock}\n$1 ${model} {`);
        }
    });

    return newSchema;
};