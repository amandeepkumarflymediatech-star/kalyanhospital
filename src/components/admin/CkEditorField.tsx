"use client";

import React, { useEffect, useRef, useState } from "react";

interface CkEditorFieldProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  uploadFolder?: "blogs" | "pages" | "general";
}

function createKalyanUploadAdapter(
  loader: { file: Promise<File | null> },
  folder: "blogs" | "pages" | "general"
) {
  let abortController: AbortController | null = null;
  return {
    async upload() {
      const file = await loader.file;
      if (!file) throw new Error("No file selected.");
      abortController = new AbortController();
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", folder);

      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: fd,
        signal: abortController.signal,
      });
      const data = (await res.json()) as { url?: string; message?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.message || "Image upload failed.");
      }
      return { default: data.url };
    },
    abort() {
      abortController?.abort();
    },
  };
}

export function CkEditorField({
  value,
  onChange,
  placeholder = "Write formatted content here...",
  minHeight = 250,
  uploadFolder = "blogs",
}: CkEditorFieldProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<{
    getData: () => string;
    setData: (d: string) => void;
    destroy: () => Promise<unknown>;
  } | null>(null);
  const latestOnChange = useRef(onChange);
  latestOnChange.current = onChange;

  const initialValueRef = useRef(value);
  const [rawMode, setRawMode] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (rawMode) return;
    let destroyed = false;
    let instance: {
      getData: () => string;
      setData: (d: string) => void;
      destroy: () => Promise<unknown>;
    } | null = null;

    async function mountEditor() {
      if (!hostRef.current) return;
      try {
        const ck = await import("ckeditor5");
        if (destroyed || !hostRef.current) return;

        hostRef.current.innerHTML = "";
        const target = document.createElement("div");
        hostRef.current.appendChild(target);

        const editor = await ck.ClassicEditor.create(target, {
          licenseKey: "GPL",
          initialData: initialValueRef.current || "",
          placeholder,
          plugins: [
            ck.Essentials,
            ck.Paragraph,
            ck.Heading,
            ck.Bold,
            ck.Italic,
            ck.Underline,
            ck.Strikethrough,
            ck.Link,
            ck.List,
            ck.BlockQuote,
            ck.Table,
            ck.TableToolbar,
            ck.Image,
            ck.ImageUpload,
            ck.ImageInsert,
            ck.ImageToolbar,
            ck.ImageResize,
            ck.Alignment,
            ck.RemoveFormat,
            ck.SourceEditing,
            ck.GeneralHtmlSupport,
            ck.Undo,
          ],
          toolbar: [
            "undo",
            "redo",
            "|",
            "heading",
            "|",
            "bold",
            "italic",
            "underline",
            "removeFormat",
            "|",
            "link",
            "bulletedList",
            "numberedList",
            "blockQuote",
            "insertTable",
            "insertImage",
            "uploadImage",
            "|",
            "alignment",
            "|",
            "sourceEditing",
          ],
          htmlSupport: {
            allow: [
              {
                name: /.*/,
                attributes: true,
                classes: true,
                styles: true,
              },
            ],
          },
        });

        // Register local Next.js upload adapter for drag/drop or upload inside CKEditor
        const fileRepo = editor.plugins.get("FileRepository") as {
          createUploadAdapter?: (loader: { file: Promise<File | null> }) => unknown;
        };
        if (fileRepo) {
          fileRepo.createUploadAdapter = (loader) =>
            createKalyanUploadAdapter(loader, uploadFolder);
        }

        if (destroyed) {
          await editor.destroy();
          return;
        }

        instance = editor;
        editorRef.current = editor;

        editor.model.document.on("change:data", () => {
          const data = editor.getData();
          initialValueRef.current = data;
          latestOnChange.current(data);
        });
      } catch (err) {
        console.error("CKEditor init failed:", err);
        if (!destroyed) setLoadFailed(true);
      }
    }

    mountEditor();

    return () => {
      destroyed = true;
      editorRef.current = null;
      if (instance) {
        instance.destroy().catch(() => {});
      }
    };
  }, [rawMode, placeholder, uploadFolder]);

  useEffect(() => {
    initialValueRef.current = value;
    if (!rawMode && editorRef.current && editorRef.current.getData() !== value) {
      editorRef.current.setData(value || "");
    }
  }, [value, rawMode]);

  return (
    <div
      className="adm-ck-wrapper"
      style={{ ["--adm-ck-min-h" as string]: `${minHeight}px` }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          marginBottom: 6,
          gap: 6,
        }}
      >
        <button
          type="button"
          className="adm-btn adm-btn-sm"
          onClick={() => setRawMode((r) => !r)}
        >
          {rawMode ? "Switch to CKEditor Visual" : "Switch to Raw HTML"}
        </button>
      </div>

      {rawMode || loadFailed ? (
        <textarea
          rows={Math.max(5, Math.round(minHeight / 26))}
          className="adm-textarea adm-textarea-mono"
          value={value}
          onChange={(e) => {
            initialValueRef.current = e.target.value;
            onChange(e.target.value);
          }}
          placeholder={placeholder}
        />
      ) : (
        <div ref={hostRef} />
      )}
    </div>
  );
}
