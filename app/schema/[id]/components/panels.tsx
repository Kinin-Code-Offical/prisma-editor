"use client";

import { Panel, PanelGroup } from "react-resizable-panels";
import { ReactFlowProvider } from "@xyflow/react";
import Diagram from "~/components/diagram/diagram";
import { CodeEditor } from "~/components/editor";
import ResizeHandle from "~/components/layout/resizePanels/ResizeHandles";
import { useState } from "react";
import { Button } from "~/components/ui/button";
import { ArrowLeftRight } from "lucide-react";

const Panels = () => {
  const [isSwapped, setIsSwapped] = useState(false);

  return (
    <ReactFlowProvider>
      <div className="relative h-full w-full">
        <Button
          variant="ghost"
          size="sm"
          className="absolute bottom-4 left-4 z-50 bg-white/50 hover:bg-white/80 dark:bg-black/50 dark:hover:bg-black/80"
          onClick={() => setIsSwapped(!isSwapped)}
          title="Swap Panels"
        >
          <ArrowLeftRight className="h-4 w-4" />
        </Button>
        <PanelGroup autoSaveId="example" direction="horizontal">
          {isSwapped ? (
            <>
              <Panel minSize={0}>
                <div className="h-full w-full overflow-hidden bg-slate-100 dark:bg-[#1e1e1e]">
                  <Diagram />
                </div>
              </Panel>
              <ResizeHandle />
              <Panel defaultSize={20} minSize={0}>
                <div className="h-full w-full overflow-hidden bg-slate-100 dark:bg-[#1e1e1e]">
                  <CodeEditor />
                </div>
              </Panel>
            </>
          ) : (
            <>
              <Panel defaultSize={20} minSize={0}>
                <div className="h-full w-full overflow-hidden bg-slate-100 dark:bg-[#1e1e1e]">
                  <CodeEditor />
                </div>
              </Panel>
              <ResizeHandle />
              <Panel minSize={0}>
                <div className="h-full w-full overflow-hidden bg-slate-100 dark:bg-[#1e1e1e]">
                  <Diagram />
                </div>
              </Panel>
            </>
          )}
        </PanelGroup>
      </div>
    </ReactFlowProvider>
  );
};

export default Panels;
