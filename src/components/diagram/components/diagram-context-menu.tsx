import {
  useCallback,
  useEffect,
  useState,
  type FC,
  type ReactNode,
} from "react";
import { useReactFlow } from "@xyflow/react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "~/components/ui/context-menu";
import { Dialog } from "~/components/ui/dialog";
import { useDownloadDiagramImage } from "~/hooks/use-download-diagram-image";
import AddOrUpdateEnumDialogContent from "./add-or-update-enum-dialog-content";
import AddOrUpdateModelDialogContent from "./add-or-update-model-dialog-content";
import { useYDoc } from "app/multiplayer/ydoc-context";
import { multiplayerState } from "app/multiplayer/multiplayer-state";
import { injectNotesToSchema } from "~/utils/note-persistence";

const DiagramContextMenu: FC<{ children: ReactNode }> = ({ children }) => {
  const download = useDownloadDiagramImage();
  const reactFlowInstance = useReactFlow();
  const { isViewOnly: readOnly, autoNodesLayout, ydoc } = useYDoc();
  const selectedNodes = reactFlowInstance.getNodes().filter((n) => n.selected);

  const autoLayout = useCallback(() => {
    void autoNodesLayout().then(() => reactFlowInstance.fitView());
  }, [autoNodesLayout, reactFlowInstance]);

  const handleGroup = useCallback(() => {
    if (selectedNodes.length < 2) return;

    // Calculate bounding box
    const x = Math.min(...selectedNodes.map((n) => n.position.x));
    const y = Math.min(...selectedNodes.map((n) => n.position.y));
    const maxX = Math.max(...selectedNodes.map((n) => n.position.x + (n.width || 0)));
    const maxY = Math.max(...selectedNodes.map((n) => n.position.y + (n.height || 0)));

    const width = maxX - x + 50;
    const height = maxY - y + 50;

    multiplayerState.nodes.push({
      id: `group-${Date.now()}`,
      type: "group",
      position: { x: x - 25, y: y - 25 },
      data: { label: "Group" },
      style: { width, height, zIndex: -1 },
    });

    const schema = ydoc.getText("schema").toString();
    const newSchema = injectNotesToSchema(
      schema,
      multiplayerState.nodes as any[],
      multiplayerState.edges as any[]
    );

    if (newSchema !== schema) {
      const _schema = ydoc.getText("schema");
      _schema.delete(0, _schema.length);
      _schema.insert(0, newSchema);
    }
  }, [selectedNodes, ydoc]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.ctrlKey) {
        if (event.key === "m" && !readOnly) {
          event.preventDefault();
          setSelectedDialog("newModel");
        } else if (event.key === "e" && !readOnly) {
          event.preventDefault();
          setSelectedDialog("newEnum");
        } else if (event.key === "l") {
          event.preventDefault();
          autoLayout();
        } else if (event.key === "d") {
          event.preventDefault();
          download();
        } else if (event.key === "g" && !readOnly) {
          event.preventDefault();
          handleGroup();
        }
      }
    },
    [autoLayout, download, readOnly, handleGroup]
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleKeyDown]);

  const [selectedDialog, setSelectedDialog] = useState<
    "newModel" | "newEnum" | null
  >(null);

  const [lastMousePosition, setLastMousePosition] = useState<{ x: number; y: number } | null>(null);

  return (
    <Dialog
      open={selectedDialog !== null}
      onOpenChange={(open) => {
        if (open === false) setSelectedDialog(null);
      }}
    >
      <ContextMenu>
        <ContextMenuTrigger onContextMenu={(e) => setLastMousePosition({ x: e.clientX, y: e.clientY })}>
          {children}
        </ContextMenuTrigger>
        <ContextMenuContent className="w-64">
          <ContextMenuItem
            inset
            onSelect={() => {
              setSelectedDialog("newModel");
            }}
            disabled={readOnly}
          >
            New Model
            <ContextMenuShortcut>⌘M</ContextMenuShortcut>
          </ContextMenuItem>

          <ContextMenuItem
            inset
            onSelect={() => {
              setSelectedDialog("newEnum");
            }}
            disabled={readOnly}
          >
            New Enum
            <ContextMenuShortcut>⌘E</ContextMenuShortcut>
          </ContextMenuItem>

          <ContextMenuItem
            inset
            onSelect={() => {
              const position = lastMousePosition
                ? reactFlowInstance.screenToFlowPosition(lastMousePosition)
                : { x: 0, y: 0 };

              const newNote = {
                id: `note-${Date.now()}`,
                type: 'note',
                position,
                data: { label: '' }
              };

              multiplayerState.nodes.push(newNote);

              // Immediate sync to schema to prevent race condition
              const schema = ydoc.getText("schema").toString();
              // We need to pass the updated nodes list including the new note
              // Since we just pushed it, multiplayerState.nodes includes it.
              // However, to be safe with proxy, we can construct the array explicitly if needed,
              // but accessing the proxy property should return the updated array.
              const newSchema = injectNotesToSchema(
                schema,
                multiplayerState.nodes as any[],
                multiplayerState.edges as any[]
              );

              if (newSchema !== schema) {
                const _schema = ydoc.getText("schema");
                _schema.delete(0, _schema.length);
                _schema.insert(0, newSchema);
              }
            }}
            disabled={readOnly}
          >
            New Note
          </ContextMenuItem>

          <ContextMenuItem
            inset
            onSelect={() => {
              const position = lastMousePosition
                ? reactFlowInstance.screenToFlowPosition(lastMousePosition)
                : { x: 0, y: 0 };

              multiplayerState.nodes.push({
                id: `group-${Date.now()}`,
                type: "group",
                position,
                data: { label: "New Group" },
                style: { width: 400, height: 400, zIndex: -1 },
              });

              const schema = ydoc.getText("schema").toString();
              const newSchema = injectNotesToSchema(
                schema,
                multiplayerState.nodes as any[],
                multiplayerState.edges as any[]
              );

              if (newSchema !== schema) {
                const _schema = ydoc.getText("schema");
                _schema.delete(0, _schema.length);
                _schema.insert(0, newSchema);
              }
            }}
            disabled={readOnly}
          >
            New Group
          </ContextMenuItem>

          {selectedNodes.length > 1 && (
            <ContextMenuItem inset onSelect={handleGroup} disabled={readOnly}>
              Group Selected
              <ContextMenuShortcut>⌘G</ContextMenuShortcut>
            </ContextMenuItem>
          )}

          {selectedNodes.length === 2 && (
            <ContextMenuItem
              inset
              onSelect={() => {
                const [source, target] = selectedNodes;
                if (!source || !target) return;
                multiplayerState.edges.push({
                  id: `e-${source.id}-${target.id}-${Date.now()}`,
                  source: source.id,
                  target: target.id,
                  type: "default",
                  style: { stroke: "#94a3b8", strokeWidth: 2 },
                });
              }}
              disabled={readOnly}
            >
              Add Link
            </ContextMenuItem>
          )}

          <ContextMenuItem inset onClick={() => autoLayout()}>
            Auto Layout
            <ContextMenuShortcut>⌘L</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem inset onClick={() => download()}>
            Download Image
            <ContextMenuShortcut>⌘D</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem
            inset
            onClick={() => {
              const schemaText = ydoc.getText("schema").toString();
              const blob = new Blob([schemaText], { type: "text/plain" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "schema.prisma";
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            Download Schema
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      {selectedDialog === "newModel" ? (
        <AddOrUpdateModelDialogContent
          onAdded={() => setSelectedDialog(null)}
        />
      ) : (
        selectedDialog === "newEnum" && (
          <AddOrUpdateEnumDialogContent
            onAdded={() => setSelectedDialog(null)}
          />
        )
      )}
    </Dialog>
  );
};

export default DiagramContextMenu;
