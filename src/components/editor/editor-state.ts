import { proxy } from "valtio";

export const editorState = proxy({
    compareSchema: null as string | null,
    scrollToModel: null as string | null,
    focusedNodeId: null as string | null,
});
