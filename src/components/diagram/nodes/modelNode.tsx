import clsx from "clsx";
import { memo, useMemo, useState, type FC } from "react";
import { useShallowCompareEffect } from "react-use";
import { Handle, Position, useUpdateNodeInternals, useReactFlow } from "@xyflow/react";
import ModelContextMenu from "../components/model-context-menu";
import ModelFieldContextMenu from "../components/model-field-context-menu";
import { type ModelNodeData } from "../util/types";
import { getHandleId } from "../util/util";
import { editorState } from "../../editor/editor-state";
import styles from "./styles.module.scss";

const ModelNode = ({ data, selected }: ModelNodeProps & { id: string, selected?: boolean }) => {
  const updateNodeInternals = useUpdateNodeInternals();
  const [isFirstRender, setIsFirstRender] = useState(true);

  const objectCols = useMemo(() => {
    const val: { [key: string]: string } = {};

    data.columns.forEach((c) => {
      if (c.kind === "object") {
        val[c.name] = c.name;
      }
    });
    return val;
  }, [data.columns]);

  useShallowCompareEffect(() => {
    if (isFirstRender && Object.keys(objectCols).length > 0) {
      setIsFirstRender(false);
      return;
    }
    updateNodeInternals(data.name);
  }, [objectCols]);

  const columns = useMemo(() => data.columns, [data.columns]);

  const handleDoubleClick = (e: React.MouseEvent) => {
    if (e.ctrlKey) {
      e.stopPropagation();
      editorState.scrollToModel = data.name;
    }
  };

  return (
    <div onDoubleClick={handleDoubleClick} className={clsx("rounded-xl transition-all duration-200", selected && "ring-2 ring-blue-500 shadow-[0_0_20px_rgba(59,130,246,0.5)]")}>
      <Model name={data.name} columns={columns} color={data.color} />
    </div>
  );
};

const Model: FC<{ name: string; columns: ModelNodeData["columns"]; color?: string }> = memo(
  ({ name, columns, color }) => {
    const updateNodeInternals = useUpdateNodeInternals();
    const [isFirstRender, setIsFirstRender] = useState(true);

    const objectCols = useMemo(() => {
      const val: { [key: string]: string } = {};

      columns.forEach((c) => {
        if (c.kind === "object") {
          val[c.name] = c.name;
        }
      });
      return val;
    }, [columns]);

    useShallowCompareEffect(() => {
      if (isFirstRender && Object.keys(objectCols).length > 0) {
        setIsFirstRender(false);
        return;
      }
      updateNodeInternals(name);
    }, [objectCols]);

    const fkMap = useMemo(() => {
      const map = new Map<string, string>();
      columns.forEach((c) => {
        if (c.kind === "object" && c.relationFromFields) {
          c.relationFromFields.forEach((fk) => {
            map.set(fk, c.type);
          });
        }
      });
      return map;
    }, [columns]);

    return (
      <div
        className="border-separate overflow-hidden rounded-xl border-[1px] border-slate-700 bg-[#0f172a] text-sm text-slate-200 shadow-xl"
        tabIndex={0}
        style={{ borderSpacing: 0, minWidth: 200 }}
      >
        <ModelContextMenu model={name}>
          <div
            className="w-full cursor-context-menu border-b-[1px] border-slate-700 p-3 px-4 text-start font-bold"
            style={{ backgroundColor: color || "#1e293b" }}
          >
            {name}
          </div>
        </ModelContextMenu>
        <div className={clsx("flex flex-col gap-1 p-2")}>
          {columns
            .filter((c) => c.kind !== "object")
            .map((col) => (
              <Column
                col={col}
                model={name}
                key={col.name}
                relationType={fkMap.get(col.name)}
              />
            ))}
          {columns.some((c) => c.kind === "object") && (
            <div className="my-1 border-t border-slate-700" />
          )}
          {columns
            .filter((c) => c.kind === "object")
            .map((col) => (
              <Column col={col} model={name} key={col.name} />
            ))}
        </div>
      </div>
    );
  }
);
Model.displayName = "Model";
export interface ModelNodeProps {
  data: ModelNodeData;
}

export default ModelNode;

const Column = memo(
  ({ col, model, relationType }: { col: ModelNodeData["columns"][0]; model: string; relationType?: string }) => {
    const isObjectType = useMemo(
      () => ["object", "enum"].includes(col.kind),
      [col.kind]
    );
    const { fitView, getNodes } = useReactFlow();

    const handleDoubleClick = (e: React.MouseEvent) => {
      const targetModel = (col.kind === "object" || col.kind === "enum") ? col.type : relationType;

      if (targetModel) {
        e.stopPropagation();
        const targetNode = getNodes().find((n) => n.data.name === targetModel);
        if (targetNode) {
          fitView({
            nodes: [{ id: targetNode.id }],
            duration: 1000,
            maxZoom: 1,
          });
        }
      }
    };

    return (
      <div
        className="relative group flex items-center justify-between rounded px-2 py-1 hover:bg-slate-800 cursor-pointer"
        onDoubleClick={handleDoubleClick}
      >
        <ModelFieldContextMenu model={model} field={col}>
          <div className="flex items-center gap-2">
            <span className={clsx("font-medium", col.isId && "text-pink-400")}>
              {col.name}
            </span>
            {col.isId && <span className="text-[10px] text-pink-400">@id</span>}
            {col.isUnique && (
              <span className="text-[10px] text-blue-400">@unique</span>
            )}
          </div>
        </ModelFieldContextMenu>
        <div className="flex items-center gap-2">
          <span
            className={clsx(
              "text-xs",
              isObjectType ? "text-emerald-400" : "text-blue-300"
            )}
          >
            {col.type}
            {col.isList && "[]"}
            {!col.isRequired && "?"}
          </span>
        </div>
        {/* Handles logic remains same but hidden visually if needed */}
        <Handle
          type="source"
          position={Position.Right}
          id={getHandleId({ modelName: model, fieldName: col.name })}
          className={clsx(
            styles.handle,
            styles.right,
            !isObjectType && "invisible" // Only show handles for relations
          )}
        />
        <Handle
          type="source"
          position={Position.Left}
          id={getHandleId({ modelName: model, fieldName: col.name })}
          className={clsx(
            styles.handle,
            styles.left,
            !isObjectType && "invisible"
          )}
        />
      </div>
    );
  }
);

Column.displayName = "Column";
