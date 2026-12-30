import React, { useEffect, useRef } from 'react';
import { EditorState, Compartment, RangeSet, StateEffect, StateField } from '@codemirror/state';
import {
  EditorView,
  Decoration,
  GutterMarker,
  gutter,
  keymap,
  lineNumbers,
  highlightActiveLineGutter,
  highlightActiveLine,
  drawSelection,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import {
  bracketMatching,
  defaultHighlightStyle,
  foldGutter,
  indentOnInput,
  syntaxHighlighting,
  StreamLanguage,
} from '@codemirror/language';
import { oneDark } from '@codemirror/theme-one-dark';
import { cpp } from '@codemirror/lang-cpp';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { java } from '@codemirror/lang-java';
import { php } from '@codemirror/lang-php';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { sql } from '@codemirror/lang-sql';
import { go } from '@codemirror/lang-go';
import { rust } from '@codemirror/lang-rust';
import { csharp } from '@codemirror/legacy-modes/mode/clike';
import { cmake } from '@codemirror/legacy-modes/mode/cmake';
import type { DiagnosticItem, LanguageId } from '../shared/types.ts';

function getLanguageExtension(language: LanguageId) {
  switch (language) {
    case 'c':
    case 'c23':
    case 'cpp':
    case 'cpp20':
    case 'cpp23':
      return cpp();
    case 'javascript':
      return javascript({ jsx: true });
    case 'typescript':
      return javascript({ typescript: true, jsx: true });
    case 'python':
      return python();
    case 'java':
      return java();
    case 'csharp':
      return StreamLanguage.define(csharp);
    case 'php':
      return php();
    case 'html':
      return html();
    case 'css':
      return css();
    case 'sql':
      return sql();
    case 'go':
      return go();
    case 'rust':
      return rust();
    case 'cmake':
      return StreamLanguage.define(cmake);
    case 'json':
      return javascript();
    default:
      return [];
  }
}

class BreakpointMarker extends GutterMarker {
  toDOM() {
    const dot = document.createElement('span');
    dot.className = 'cm-breakpoint-marker';
    dot.title = 'Breakpoint (click to remove)';
    return dot;
  }
}

const bpMarker = new BreakpointMarker();
const setBreakpointsEffect = StateEffect.define<number[]>();
const setHighlightLinesEffect = StateEffect.define<{
  errorLines: number[];
  warningLines: number[];
  debugLine: number | null;
}>();

const breakpointField = StateField.define<RangeSet<GutterMarker>>({
  create() {
    return RangeSet.empty;
  },
  update(set, tr) {
    set = set.map(tr.changes);
    for (const e of tr.effects) {
      if (e.is(setBreakpointsEffect)) {
        const markers = e.value
          .filter((ln) => ln >= 1 && ln <= tr.state.doc.lines)
          .sort((a, b) => a - b)
          .map((ln) => bpMarker.range(tr.state.doc.line(ln).from));
        return RangeSet.of(markers, true);
      }
    }
    return set;
  },
});

const errorDeco = Decoration.line({ class: 'cm-line-error' });
const warnDeco = Decoration.line({ class: 'cm-line-warning' });
const debugDeco = Decoration.line({ class: 'cm-line-debug-active' });

const lineHighlightField = StateField.define({
  create() {
    return Decoration.none;
  },
  update(decos, tr) {
    decos = decos.map(tr.changes);
    for (const e of tr.effects) {
      if (e.is(setHighlightLinesEffect)) {
        const ranges: Array<{ from: number; value: Decoration }> = [];
        const totalLines = tr.state.doc.lines;
        const { errorLines, warningLines, debugLine } = e.value;
        for (const ln of errorLines) {
          if (ln >= 1 && ln <= totalLines) {
            ranges.push({ from: tr.state.doc.line(ln).from, value: errorDeco });
          }
        }
        for (const ln of warningLines) {
          if (ln >= 1 && ln <= totalLines && !errorLines.includes(ln)) {
            ranges.push({ from: tr.state.doc.line(ln).from, value: warnDeco });
          }
        }
        if (debugLine && debugLine >= 1 && debugLine <= totalLines) {
          ranges.push({ from: tr.state.doc.line(debugLine).from, value: debugDeco });
        }
        ranges.sort((a, b) => a.from - b.from);
        return Decoration.set(
          ranges.map((r) => r.value.range(r.from)),
          true
        );
      }
    }
    return decos;
  },
  provide: (f) => EditorView.decorations.from(f),
});

interface CodeEditorProps {
  fileKey: string;
  value: string;
  language: LanguageId;
  theme: 'dark' | 'light';
  breakpoints: number[];
  diagnostics: DiagnosticItem[];
  activeDebugLine: number | null;
  jumpToLine: { line: number; seq: number } | null;
  onChange: (nextValue: string) => void;
  onToggleBreakpoint: (line: number) => void;
  onCursorChange: (pos: { line: number; col: number; offset: number }) => void;
  onSelectionChange?: (sel: { from: number; to: number; text: string }) => void;
  onSave: () => void;
  onRequestCompletion: (offset: number) => void;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  fileKey,
  value,
  language,
  theme,
  breakpoints,
  diagnostics,
  activeDebugLine,
  jumpToLine,
  onChange,
  onToggleBreakpoint,
  onCursorChange,
  onSelectionChange,
  onSave,
  onRequestCompletion,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const themeComp = useRef(new Compartment());
  const langComp = useRef(new Compartment());
  const callbacksRef = useRef({
    onChange,
    onToggleBreakpoint,
    onCursorChange,
    onSelectionChange,
    onSave,
    onRequestCompletion,
  });
  callbacksRef.current = {
    onChange,
    onToggleBreakpoint,
    onCursorChange,
    onSelectionChange,
    onSave,
    onRequestCompletion,
  };

  useEffect(() => {
    if (!hostRef.current) return;

    const bpGutter = gutter({
      class: 'cm-breakpoint-gutter',
      markers: (v) => v.state.field(breakpointField),
      initialSpacer: () => bpMarker,
      domEventHandlers: {
        mousedown(view, line) {
          const lineNo = view.state.doc.lineAt(line.from).number;
          callbacksRef.current.onToggleBreakpoint(lineNo);
          return true;
        },
      },
    });

    const state = EditorState.create({
      doc: value,
      extensions: [
        breakpointField,
        lineHighlightField,
        bpGutter,
        lineNumbers(),
        highlightActiveLineGutter(),
        foldGutter(),
        drawSelection(),
        history(),
        indentOnInput(),
        bracketMatching(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        keymap.of([
          indentWithTab,
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
          {
            key: 'Mod-s',
            preventDefault: true,
            run: () => {
              callbacksRef.current.onSave();
              return true;
            },
          },
          {
            key: 'Mod-Shift-i',
            preventDefault: true,
            run: (v) => {
              callbacksRef.current.onRequestCompletion(v.state.selection.main.head);
              return true;
            },
          },
        ]),
        langComp.current.of(getLanguageExtension(language)),
        themeComp.current.of(
          theme === 'dark' ? oneDark : syntaxHighlighting(defaultHighlightStyle, { fallback: true })
        ),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            callbacksRef.current.onChange(update.state.doc.toString());
          }
          if (update.selectionSet || update.docChanged) {
            const main = update.state.selection.main;
            const head = main.head;
            const line = update.state.doc.lineAt(head);
            callbacksRef.current.onCursorChange({
              line: line.number,
              col: head - line.from + 1,
              offset: head,
            });
            if (callbacksRef.current.onSelectionChange) {
              callbacksRef.current.onSelectionChange({
                from: main.from,
                to: main.to,
                text: main.empty ? '' : update.state.sliceDoc(main.from, main.to),
              });
            }
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Rebuild editor cleanly only when switching active file
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileKey]);

  // Keep external updates (like approved AI patch or restored backup) in sync
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  // Sync theme
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeComp.current.reconfigure(
        theme === 'dark' ? oneDark : syntaxHighlighting(defaultHighlightStyle, { fallback: true })
      ),
    });
  }, [theme]);

  // Sync language grammar
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: langComp.current.reconfigure(getLanguageExtension(language)),
    });
  }, [language]);

  // Sync breakpoints
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ effects: setBreakpointsEffect.of(breakpoints) });
  }, [breakpoints, fileKey, value]);

  // Sync diagnostic & debug line highlights
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const errorLines = diagnostics.filter((d) => d.severity === 'error').map((d) => d.line);
    const warningLines = diagnostics.filter((d) => d.severity === 'warning').map((d) => d.line);
    view.dispatch({
      effects: setHighlightLinesEffect.of({
        errorLines,
        warningLines,
        debugLine: activeDebugLine,
      }),
    });
  }, [diagnostics, activeDebugLine, fileKey, value]);

  // Jump to line on diagnostic click or debug step
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !jumpToLine) return;
    const safeLine = Math.min(Math.max(1, jumpToLine.line), view.state.doc.lines);
    const info = view.state.doc.line(safeLine);
    view.dispatch({
      selection: { anchor: info.from },
      effects: EditorView.scrollIntoView(info.from, { y: 'center' }),
    });
    view.focus();
  }, [jumpToLine]);

  return <div ref={hostRef} className="w-full h-full overflow-hidden" />;
};
