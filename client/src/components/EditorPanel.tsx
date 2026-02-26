import { useEffect, useRef, useCallback } from 'react';
import MonacoEditor from '@monaco-editor/react';
import type { editor } from 'monaco-editor';
import type { FileItem } from './FileTree';

interface Props {
  file: FileItem;
  content: string;
  isDirty: boolean;
  onContentChange: (content: string) => void;
  fontSize: number;
  theme: 'dark' | 'light';
}

function getLanguage(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    js: 'javascript', mjs: 'javascript', cjs: 'javascript',
    ts: 'typescript', tsx: 'typescript', jsx: 'javascript',
    html: 'html', htm: 'html',
    css: 'css', scss: 'scss', sass: 'sass',
    json: 'json', jsonc: 'json',
    md: 'markdown', mdx: 'markdown',
    xml: 'xml', svg: 'xml',
    py: 'python', rb: 'ruby', go: 'go', rs: 'rust',
    sh: 'shell', bash: 'shell',
    yaml: 'yaml', yml: 'yaml',
    toml: 'ini',
    sql: 'sql',
    php: 'php',
    java: 'java', kt: 'kotlin',
    c: 'c', cpp: 'cpp', h: 'cpp',
    cs: 'csharp',
    txt: 'plaintext',
  };
  return map[ext] ?? 'plaintext';
}

function isImageFile(fileName: string): boolean {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  return ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'bmp'].includes(ext);
}

function isPdfFile(fileName: string): boolean {
  return fileName.toLowerCase().endsWith('.pdf');
}

export default function EditorPanel({ file, content, isDirty, onContentChange, fontSize, theme }: Props) {
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);

  const handleEditorDidMount = useCallback((ed: editor.IStandaloneCodeEditor) => {
    editorRef.current = ed;
  }, []);

  if (isImageFile(file.fileName)) {
    const url = `/api/files/content/${file.id}`;
    return (
      <div className="flex-1 flex items-center justify-center bg-gray-950 p-8">
        <div className="text-center">
          <img src={url} alt={file.fileName} className="max-w-full max-h-[70vh] rounded-lg shadow-xl object-contain" />
          <p className="text-gray-500 text-sm mt-4">{file.fileName}</p>
        </div>
      </div>
    );
  }

  if (isPdfFile(file.fileName)) {
    const url = `/api/files/content/${file.id}`;
    return (
      <div className="flex-1 flex flex-col bg-gray-950">
        <iframe src={url} className="flex-1 w-full" title={file.fileName} />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-hidden">
      <MonacoEditor
        height="100%"
        language={getLanguage(file.fileName)}
        value={content}
        theme={theme === 'dark' ? 'vs-dark' : 'light'}
        onChange={val => onContentChange(val ?? '')}
        onMount={handleEditorDidMount}
        options={{
          fontSize,
          fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
          fontLigatures: true,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          wordWrap: 'on',
          lineNumbers: 'on',
          renderLineHighlight: 'all',
          tabSize: 2,
          insertSpaces: true,
          automaticLayout: true,
          padding: { top: 16, bottom: 16 },
          smoothScrolling: true,
          cursorBlinking: 'smooth',
          cursorSmoothCaretAnimation: 'on',
        }}
      />
    </div>
  );
}
