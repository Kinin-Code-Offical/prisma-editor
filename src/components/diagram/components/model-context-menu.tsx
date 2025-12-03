import {
  DMMfModifier,
  RemoveModelCommand,
} from "~/lib/prisma-dmmf-modifier";
import { useYDoc } from "app/multiplayer/ydoc-context";
import { useState, type FC, type ReactNode } from "react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
  ContextMenuSeparator,
} from "~/components/ui/context-menu";
import { Dialog } from "~/components/ui/dialog";
import AddOrUpdateModelDialogContent from "./add-or-update-model-dialog-content";
import AddOrUpdateModelFieldDialogContent from "./add-or-update-model-field-dialog-content";
import { apiClient } from "~/utils/api";
import { replaceTextDocContent } from "app/schema/[id]/doc-utils";
import { multiplayerState } from "app/multiplayer/multiplayer-state";

const COLORS = [
  { name: "Default", value: undefined },
  { name: "Blue", value: "#3b82f6" },
  { name: "Green", value: "#22c55e" },
  { name: "Yellow", value: "#eab308" },
  { name: "Red", value: "#ef4444" },
  { name: "Purple", value: "#a855f7" },
  { name: "Orange", value: "#f97316" },
  { name: "Gray", value: "#64748b" },
];

import { editorState } from "../../editor/editor-state";

const ModelContextMenu: FC<{ children: ReactNode; model: string }> = ({
  children,
  model,
}) => {
  const { getDmmf, ydoc, isViewOnly: readOnly } = useYDoc();

  const [selectedDialog, setSelectedDialog] = useState<
    "updateModel" | "addField" | null
  >(null);

  const setModelColor = (color: string | undefined) => {
    const nodeIndex = multiplayerState.nodes.findIndex(
      (n) => n.data.name === model
    );
    if (nodeIndex !== -1 && multiplayerState.nodes[nodeIndex]) {
      multiplayerState.nodes[nodeIndex]!.data = {
        ...multiplayerState.nodes[nodeIndex]!.data,
        color,
      };
    }
  };

  return (
    <Dialog
      open={selectedDialog !== null}
      onOpenChange={(open) => {
        if (open === false) setSelectedDialog(null);
      }}
    >
      <ContextMenu>
        <ContextMenuTrigger>{children} </ContextMenuTrigger>
        <ContextMenuContent className="w-64">
          <ContextMenuItem
            inset
            onSelect={() => {
              editorState.focusedNodeId = model;
            }}
          >
            Show Connections
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            inset
            onSelect={() => {
              setSelectedDialog("updateModel");
            }}
            disabled={readOnly}
          >
            Update Model
          </ContextMenuItem>
          <ContextMenuItem
            inset
            onSelect={() => {
              setSelectedDialog("addField");
            }}
            disabled={readOnly}
          >
            Add Field
          </ContextMenuItem>
          <ContextMenuSub>
            <ContextMenuSubTrigger inset disabled={readOnly}>
              Color
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="w-48">
              {COLORS.map((color) => (
                <ContextMenuItem
                  key={color.name}
                  onSelect={() => setModelColor(color.value)}
                >
                  <div className="flex items-center gap-2">
                    <div
                      className="h-4 w-4 rounded-full border border-slate-200"
                      style={{ backgroundColor: color.value || "transparent" }}
                    />
                    {color.name}
                  </div>
                </ContextMenuItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>
          <ContextMenuSeparator />
          <ContextMenuItem
            inset
            onSelect={async () => {
              const dmmf = await getDmmf();
              if (dmmf?.datamodel) {
                const dMMfModifier = new DMMfModifier(dmmf.datamodel);
                const addCommand = new RemoveModelCommand(model);
                dMMfModifier.do(addCommand);
                const schema = await apiClient.dmmf.dmmfToPrismaSchema.mutate({
                  dmmf: dMMfModifier.get(),
                  config: dmmf.config,
                });
                replaceTextDocContent(ydoc.getText("schema"), schema);
              }
            }}
            className="flex cursor-pointer items-center text-red-600 focus:bg-red-50 dark:focus:bg-red-700/10"
            disabled={readOnly}
          >
            Remove Model
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      {selectedDialog === "updateModel" ? (
        <AddOrUpdateModelDialogContent
          model={model}
          onAdded={() => setSelectedDialog(null)}
        />
      ) : (
        selectedDialog === "addField" && (
          <AddOrUpdateModelFieldDialogContent
            model={model}
            onAdded={() => setSelectedDialog(null)}
          />
        )
      )}
    </Dialog>
  );
};

export default ModelContextMenu;
