import { multiplayerState } from "app/multiplayer/multiplayer-state";
import { useYDoc } from "app/multiplayer/ydoc-context";
import { debounce } from "lodash";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  ConnectionMode,
  type Edge,
  type Node,
  type NodeChange,
  ReactFlow,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useSnapshot } from "valtio";
import DiagramContextMenu from "./components/diagram-context-menu";
import relationEdge from "./edges/relationEdge";
import EnumNode from "./nodes/enumNode";
import ModelNode from "./nodes/modelNode";
import NoteNode from "./nodes/noteNode";
import GroupNode from "./nodes/groupNode";

const nodeTypes = {
  model: ModelNode,
  enum: EnumNode,
  note: NoteNode,
  group: GroupNode,
};

const edgeTypes = {
  relation: relationEdge,
};

import { editorState } from "../editor/editor-state";

const Diagram = () => {
  const snap = useSnapshot(multiplayerState);
  const editorSnap = useSnapshot(editorState);
  const sharedNodes = useMemo(
    () => (snap.nodes as Node<any, string>[]) || [],
    [snap.nodes]
  );
  const [nodes, setNodes] = useNodesState(sharedNodes);

  const { diagramFocusRef, madeChangesState, autoNodesLayout } = useYDoc();
  const [isFirstLoad, setIsFirstLoad] = useState(true);
  const reactFlowInstance = useReactFlow();

  // Calculate dimmed nodes based on focus
  const displayNodes = useMemo(() => {
    if (!editorSnap.focusedNodeId) return nodes;

    const focusedNode = nodes.find(n => n.data.name === editorSnap.focusedNodeId);
    if (!focusedNode) return nodes;

    const connectedEdges = (snap.edges || []).filter(
      (e) => e.source === focusedNode.id || e.target === focusedNode.id
    );

    const connectedNodeIds = new Set([
      focusedNode.id,
      ...connectedEdges.map((e) => e.source === focusedNode.id ? e.target : e.source)
    ]);

    return nodes.map((node) => ({
      ...node,
      style: {
        ...node.style,
        opacity: connectedNodeIds.has(node.id) ? 1 : 0.2,
        transition: 'opacity 0.3s ease-in-out'
      },
    }));
  }, [nodes, editorSnap.focusedNodeId, snap.edges]);

  const displayEdges = useMemo(() => {
    if (!editorSnap.focusedNodeId) return (snap.edges || []) as Edge<any>[];

    const focusedNode = nodes.find(n => n.data.name === editorSnap.focusedNodeId);
    if (!focusedNode) return (snap.edges || []) as Edge<any>[];

    return ((snap.edges || []) as Edge<any>[]).map(edge => ({
      ...edge,
      style: {
        ...edge.style,
        opacity: (edge.source === focusedNode.id || edge.target === focusedNode.id) ? 1 : 0.1,
        stroke: (edge.source === focusedNode.id || edge.target === focusedNode.id) ? '#3b82f6' : edge.style?.stroke
      },
      animated: (edge.source === focusedNode.id || edge.target === focusedNode.id)
    }));
  }, [snap.edges, editorSnap.focusedNodeId, nodes]);

  // Sync local node state with shared state
  useEffect(() => {
    setNodes(sharedNodes);
    if (isFirstLoad && sharedNodes.length > 0) {
      setIsFirstLoad(false);
      void autoNodesLayout();
    }
  }, [sharedNodes, setNodes, isFirstLoad, autoNodesLayout]);

  // Debounced update function for server (nodes only)
  const updateServerNodes = useMemo(
    () =>
      debounce((newNodes: Node<any, string>[]) => {
        multiplayerState.nodes = newNodes;
      }, 200),
    []
  );

  // Custom node change handler
  const handleNodesChange = useCallback(
    (changes: NodeChange[]) => {
      setNodes((prevNodes) => {
        const clonedPreviousNodes = JSON.parse(JSON.stringify(prevNodes)) as Node<any, string>[];
        const updatedNodes = applyNodeChanges(changes, clonedPreviousNodes);
        const hasPositionChange = changes.some(
          (change) => "position" in change
        );
        if (hasPositionChange) updateServerNodes(updatedNodes);
        return updatedNodes;
      });
    },
    [setNodes, updateServerNodes]
  );

  return (
    <div className="h-full w-full">
      <div className="zoompanflow">
        <div className="reactflow-wrapper">
          <DiagramContextMenu>
            <ReactFlow
              nodes={displayNodes}
              edges={displayEdges}
              fitView
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              connectionMode={ConnectionMode.Loose}
              minZoom={0.1}
              onPaneClick={() => {
                editorState.focusedNodeId = null;
              }}
              onNodeDoubleClick={(_, node) => {
                reactFlowInstance.fitView({
                  nodes: [{ id: node.id }],
                  duration: 1000,
                  maxZoom: 1,
                });
              }}
              onEdgesChange={(change) => {
                multiplayerState.edges = applyEdgeChanges(
                  change,
                  multiplayerState.edges
                );
              }}
              onNodesChange={handleNodesChange}
              onNodeDragStart={() => {
                madeChangesState[1](true);
                if (diagramFocusRef.current === true) return;
                diagramFocusRef.current = true;
              }}
              onNodeDragStop={(_event, node, _nodes) => {
                if (diagramFocusRef.current === true) {
                  setTimeout(() => {
                    diagramFocusRef.current = false;
                  }, 2000);
                }

                if (node.type !== 'model') return;

                const intersections = reactFlowInstance.getIntersectingNodes(node).filter((n) => n.type === 'group');
                const groupNode = intersections[intersections.length - 1];

                const currentParentId = node.parentId;
                const currentParent = currentParentId ? multiplayerState.nodes.find(n => n.id === currentParentId) : null;

                // Calculate absolute position of the dragged node
                let absPos = { x: node.position.x, y: node.position.y };
                if (currentParent) {
                  absPos = {
                    x: currentParent.position.x + node.position.x,
                    y: currentParent.position.y + node.position.y
                  };
                }

                if (groupNode) {
                  if (groupNode.id !== currentParentId) {
                    // Attach to new group
                    const relPos = {
                      x: absPos.x - groupNode.position.x,
                      y: absPos.y - groupNode.position.y
                    };

                    const newNodes = multiplayerState.nodes.map(n => {
                      if (n.id === node.id) {
                        return {
                          ...n,
                          parentId: groupNode.id,
                          position: relPos,
                          // extent: 'parent' // Disabled to allow dragging out
                        };
                      }
                      return n;
                    });
                    multiplayerState.nodes = newNodes;
                  }
                } else {
                  if (currentParentId) {
                    // Detach
                    const newNodes = multiplayerState.nodes.map(n => {
                      if (n.id === node.id) {
                        const { parentId, extent, ...rest } = n;
                        return {
                          ...rest,
                          position: absPos
                        };
                      }
                      return n;
                    });
                    multiplayerState.nodes = newNodes;
                  }
                }
              }}
            >
              <Background color="grey" />
            </ReactFlow>
          </DiagramContextMenu>
        </div>
        <svg width="0" height="0">
          <defs>
            <marker
              id="relation-one"
              markerWidth="12.5"
              markerHeight="12.5"
              viewBox="-10 -10 20 20"
              orient="auto-start-reverse"
              refX="-10"
              refY="0"
            >
              <polyline
                className="stroke-current text-[#5c7194]"
                strokeWidth="3"
                strokeLinecap="square"
                fill="none"
                points="-10,-8 -10,8"
              />
              <line
                x1="-8"
                y1="0"
                x2="0"
                y2="0"
                className="stroke-current text-[#5c7194]"
                strokeLinejoin="round"
                strokeLinecap="square"
                strokeWidth="1.5"
                fill="none"
              />
            </marker>
            <marker
              id="relation-one-selected"
              markerWidth="12.5"
              markerHeight="12.5"
              viewBox="-10 -10 20 20"
              orient="auto-start-reverse"
              refX="-10"
              refY="0"
            >
              <polyline
                className="stroke-current text-black"
                strokeWidth="3"
                strokeLinecap="square"
                fill="none"
                points="-10,-8 -10,8"
              />
              <line
                x1="-8"
                y1="0"
                x2="0"
                y2="0"
                className="stroke-current text-black"
                strokeLinejoin="round"
                strokeLinecap="square"
                strokeWidth="1.5"
                fill="none"
              />
            </marker>

            <marker
              id="relation-many"
              markerWidth="12.5"
              markerHeight="12.5"
              viewBox="-10 -10 20 20"
              orient="auto-start-reverse"
              refX="-10"
              refY="0"
            >
              <polyline
                className="stroke-current text-[#5c7194]"
                strokeLinejoin="round"
                strokeLinecap="square"
                strokeWidth="1.5"
                fill="none"
                points="0,-8 -10,0 0,8"
              />
              <line
                x1="-8"
                y1="0"
                x2="0"
                y2="0"
                className="stroke-current text-[#5c7194]"
                strokeLinejoin="round"
                strokeLinecap="square"
                strokeWidth="1.5"
                fill="none"
              />
            </marker>
            <marker
              id="relation-many-selected"
              markerWidth="12.5"
              markerHeight="12.5"
              viewBox="-10 -10 20 20"
              orient="auto-start-reverse"
              refX="-10"
              refY="0"
            >
              <polyline
                className="stroke-current text-black"
                strokeLinejoin="round"
                strokeLinecap="square"
                strokeWidth="1.5"
                fill="none"
                points="0,-8 -10,0 0,8"
              />
              <line
                x1="-8"
                y1="0"
                x2="0"
                y2="0"
                className="stroke-current text-black"
                strokeLinejoin="round"
                strokeLinecap="square"
                strokeWidth="1.5"
                fill="none"
              />
            </marker>

            <marker
              id="relation-one-dark"
              markerWidth="12.5"
              markerHeight="12.5"
              viewBox="-10 -10 20 20"
              orient="auto-start-reverse"
              refX="-10"
              refY="0"
            >
              <polyline
                className="text-edge stroke-current"
                strokeWidth="3"
                strokeLinecap="square"
                fill="none"
                points="-10,-8 -10,8"
              />
              <line
                x1="-8"
                y1="0"
                x2="0"
                y2="0"
                className="text-edge stroke-current"
                strokeLinejoin="round"
                strokeLinecap="square"
                strokeWidth="1.5"
                fill="none"
              />
            </marker>
            <marker
              id="relation-one-selected-dark"
              markerWidth="12.5"
              markerHeight="12.5"
              viewBox="-10 -10 20 20"
              orient="auto-start-reverse"
              refX="-10"
              refY="0"
            >
              <polyline
                className="stroke-current text-white"
                strokeWidth="3"
                strokeLinecap="square"
                fill="none"
                points="-10,-8 -10,8"
              />
              <line
                x1="-8"
                y1="0"
                x2="0"
                y2="0"
                className="stroke-current text-white"
                strokeLinejoin="round"
                strokeLinecap="square"
                strokeWidth="1.5"
                fill="none"
              />
            </marker>

            <marker
              id="relation-many-dark"
              markerWidth="12.5"
              markerHeight="12.5"
              viewBox="-10 -10 20 20"
              orient="auto-start-reverse"
              refX="-10"
              refY="0"
            >
              <polyline
                className="stroke-current text-[#5c7194]"
                strokeLinejoin="round"
                strokeLinecap="square"
                strokeWidth="1.5"
                fill="none"
                points="0,-8 -10,0 0,8"
              />
              <line
                x1="-8"
                y1="0"
                x2="0"
                y2="0"
                className="stroke-current text-[#5c7194]"
                strokeLinejoin="round"
                strokeLinecap="square"
                strokeWidth="1.5"
                fill="none"
              />
            </marker>
            <marker
              id="relation-many-selected-dark"
              markerWidth="12.5"
              markerHeight="12.5"
              viewBox="-10 -10 20 20"
              orient="auto-start-reverse"
              refX="-10"
              refY="0"
            >
              <polyline
                className="stroke-current text-white"
                strokeLinejoin="round"
                strokeLinecap="square"
                strokeWidth="1.5"
                fill="none"
                points="0,-8 -10,0 0,8"
              />
              <line
                x1="-8"
                y1="0"
                x2="0"
                y2="0"
                className="stroke-current text-white"
                strokeLinejoin="round"
                strokeLinecap="square"
                strokeWidth="1.5"
                fill="none"
              />
            </marker>
          </defs>
        </svg>
      </div>
    </div>
  );
};

export default Diagram;
