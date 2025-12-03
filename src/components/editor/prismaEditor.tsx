import Editor, { DiffEditor, useMonaco } from "@monaco-editor/react";
import { multiplayerState } from "app/multiplayer/multiplayer-state";
import { useYDoc } from "app/multiplayer/ydoc-context";
import { type editor } from "monaco-editor";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useState } from "react";
import { useSnapshot } from "valtio";
import { MonacoBinding } from "y-monaco";
import * as prismaLanguage from "./util/prismaLang";
import { editorState } from "./editor-state";
import { Button } from "../ui/button";
import { useReactFlow } from "@xyflow/react";

const PrismaEditor = () => {
  const [editor, setEditor] = useState<editor.IStandaloneCodeEditor | null>(
    null
  );

  const { provider, ydoc, editorFocusState, madeChangesState, isViewOnly } = useYDoc();
  const schema = useMemo(() => ydoc.getText("schema"), [ydoc]);
  const uiSnap = useSnapshot(editorState);
  const reactFlowInstance = useReactFlow();

  const monaco = useMonaco();
  const model = monaco?.editor
    .getModels()
    .find((m) => m.getLanguageId() === "prisma");

  useEffect(() => {
    if (!model || !editor || !provider || !monaco) return;

    const monacoBinding = new MonacoBinding(
      schema,
      model,
      new Set([editor]),
      provider.awareness
    );

    // Add Ctrl+Click navigation
    const disposable = editor.onMouseDown((e) => {
      if (e.event.ctrlKey && e.event.browserEvent.detail === 2 && e.target.type === monaco.editor.MouseTargetType.CONTENT_TEXT) {
        const word = editor.getModel()?.getWordAtPosition(e.target.position!);
        if (word) {
          const node = reactFlowInstance.getNodes().find(n => n.data.name === word.word);
          if (node) {
            reactFlowInstance.fitView({ nodes: [node], duration: 1000, maxZoom: 1 });
          }
        }
      }
    });

    return () => {
      monacoBinding.destroy();
      disposable.dispose();
    };
  }, [model, editor, ydoc, provider?.awareness, provider, schema, reactFlowInstance, monaco]);

  useEffect(() => {
    if (!editor || !model || !uiSnap.scrollToModel) return;

    const matches = model.findMatches(
      `model ${uiSnap.scrollToModel}`,
      false,
      false,
      true,
      null,
      true
    );

    if (matches.length > 0) {
      const match = matches[0];
      if (match) {
        editor.revealPositionInCenter({ lineNumber: match.range.startLineNumber, column: 1 });
        editor.setPosition({ lineNumber: match.range.startLineNumber, column: 1 });
        editor.focus();
        editorState.scrollToModel = null;
      }
    }
  }, [editor, model, uiSnap.scrollToModel]);

  useEffect(() => {
    if (monaco) {
      monaco.languages.register({ id: "prisma" });
      monaco.languages.setLanguageConfiguration(
        "prisma",
        prismaLanguage.config
      );
      monaco.languages.setMonarchTokensProvider(
        "prisma",
        prismaLanguage.language
      );
    }
  }, [monaco]);

  const snap = useSnapshot(multiplayerState);

  useEffect(() => {
    if (!monaco) return;
    const markers = snap.parseErrors.map<editor.IMarkerData>((err) => ({
      message: err.reason,
      startLineNumber: Number(err.row),
      endLineNumber: Number(err.row),
      startColumn: 0,
      endColumn: 9999,
      severity: 8,
    }));

    if (model) monaco.editor.setModelMarkers(model, "schema", markers);
  }, [model, monaco, snap.parseErrors]);

  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (!editor) return;
    editor.onDidBlurEditorWidget(() => {
      if (editorFocusState[0] === false) return;
      setTimeout(() => {
        editorFocusState[1](false);
      }, 1000);
    });
    editor.onKeyDown(() => {
      madeChangesState[1](true)
      if (editorFocusState[0] === true) return;
      editorFocusState[1](true);
    })

  }, [editor, editorFocusState, madeChangesState]);

  if (uiSnap.compareSchema) {
    return (
      <div className="relative h-full w-full">
        <Button
          variant="destructive"
          size="sm"
          className="absolute right-4 top-4 z-50"
          onClick={() => (editorState.compareSchema = null)}
        >
          Close Comparison
        </Button>
        <DiffEditor
          original={uiSnap.compareSchema}
          modified={schema.toString()}
          language="prisma"
          theme={resolvedTheme === "dark" ? "vs-dark" : "vs"}
          options={{
            readOnly: true,
            renderSideBySide: true,
            minimap: { enabled: false },
          }}
        />
      </div>
    );
  }

  return (
    <div className="h-full">
      <Editor
        key="prisma"
        language="prisma"
        theme={resolvedTheme === "dark" ? "vs-dark" : "vs"}
        loading="Loading..."
        path="prisma"
        options={{
          minimap: { enabled: false },
          smoothScrolling: true,
          cursorSmoothCaretAnimation: "on",
          scrollBeyondLastLine: true,
          readOnly: isViewOnly
        }}
        onMount={(editor) => setEditor(editor)}

      />
    </div>
  );
};

export default PrismaEditor;
