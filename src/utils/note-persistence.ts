import { type Node, type Edge } from "@xyflow/react";

export interface NoteData {
    id: string;
    content: string;
    x: number;
    y: number;
    linkedModel?: string;
}

export const parseNotesFromSchema = (schema: string): NoteData[] => {
    const notes: NoteData[] = [];

    // Parse Global Notes
    // //////////////////////////////////////
    // // NOTE : <content> //
    // /////////////////////////////////////
    // Regex explanation:
    // \/{30,} matches 30 or more slashes
    // \s*\n matches optional whitespace and newline
    // \/\/\s*NOTE\s*:\s* matches "// NOTE :" with optional spaces
    // (.*?) captures the content non-greedily
    // \s*\/\/\s*\n matches " //" and newline
    // \/{30,} matches 30 or more slashes
    const globalNoteRegex = /\/{30,}\s*\n\/\/\s*NOTE\s*:\s*(.*?)\s*\/\/\s*\n\/{30,}/g;

    let match;
    // We need to reset lastIndex because we're using exec in a loop with global flag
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

    return notes;
};

export const injectNotesToSchema = (schema: string, nodes: Node[], edges: Edge[]): string => {
    // First, remove existing note blocks to avoid duplication
    let newSchema = schema
        .replace(/\/{30,}\s*\n\/\/\s*NOTE\s*:\s*.*?\s*\/\/\s*\n\/{30,}\s*/g, '')
        .replace(/\/{10,}@Model::.*?\/{10,}\s*\n\/\/\/\s*NOTE\s*:\s*.*?\s*\/\/\/\s*\n\/{10,}\[.*?\]\/{10,}\s*/g, '');

    // Filter note nodes
    const noteNodes = nodes.filter(n => n.type === 'note');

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
    if (globalNotes.length > 0) {
        const globalNotesString = globalNotes.map(note => {
            const content = (note.data.label as string) || "";
            return `//////////////////////////////////////\n// NOTE : ${content} //\n/////////////////////////////////////`;
        }).join('\n\n');

        newSchema = globalNotesString + '\n\n' + newSchema.trimStart();
    }

    // Inject Connected Notes above models
    connectedNotes.forEach(({ node, model }) => {
        const content = (node.data.label as string) || "";
        const x = Math.round(node.position.x);
        const y = Math.round(node.position.y);
        const noteBlock = `///////////@Model::${model}/////////////\n/// NOTE : ${content} ///\n/////////////////[${x}:${y}]/////////////////`;

        // Find the model definition
        // model ModelName { or enum ModelName {
        // We use a regex that matches the start of the model definition
        const modelRegex = new RegExp(`(model|enum)\\s+${model}\\s+{`);

        if (modelRegex.test(newSchema)) {
            newSchema = newSchema.replace(modelRegex, `${noteBlock}\n$1 ${model} {`);
        } else {
            // If model not found (maybe deleted?), treat as global or append? 
            // For now, ignore or append to top? Let's ignore to be safe.
        }
    });

    return newSchema;
};
