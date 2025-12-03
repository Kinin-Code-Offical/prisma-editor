import { memo } from "react";
import { Handle, NodeProps, Position } from "@xyflow/react";

const NoteNode = ({ data, id }: NodeProps) => {
    return (
        <div className="bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-700 border p-4 rounded-lg shadow-sm min-w-[200px] max-w-[400px]">
            <Handle type="target" position={Position.Top} className="!bg-yellow-400" />
            <Handle type="source" position={Position.Bottom} className="!bg-yellow-400" />
            <Handle type="target" position={Position.Left} className="!bg-yellow-400" />
            <Handle type="source" position={Position.Right} className="!bg-yellow-400" />

            <div className="font-semibold text-xs mb-2 text-yellow-600 dark:text-yellow-500 uppercase tracking-wider">Note</div>
            <textarea
                className="w-full min-h-[100px] bg-transparent resize-y outline-none text-sm text-gray-700 dark:text-gray-200 placeholder:text-gray-400 dark:placeholder:text-gray-600 font-sans"
                defaultValue={data.label as string}
                placeholder="Write something..."
                onBlur={(e) => {
                    // We will implement the update logic later if needed, 
                    // for now let's rely on the fact that we might need to pass a handler
                    if (data.onChange) {
                        (data.onChange as (id: string, val: string) => void)(id, e.target.value);
                    }
                }}
            />
        </div>
    );
};

export default memo(NoteNode);
