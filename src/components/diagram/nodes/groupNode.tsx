import { memo } from "react";
import { NodeProps, NodeResizer } from "@xyflow/react";

const GroupNode = ({ data, selected }: NodeProps) => {
    return (
        <>
            <NodeResizer minWidth={200} minHeight={200} isVisible={selected} />
            <div className="h-full w-full rounded-lg border-2 border-dashed border-slate-300 bg-slate-50/50 p-4 dark:border-slate-700 dark:bg-slate-900/20">
                <div className="mb-2 font-semibold text-slate-500 dark:text-slate-400">
                    {data.label as string || "Group"}
                </div>
            </div>
        </>
    );
};

export default memo(GroupNode);
