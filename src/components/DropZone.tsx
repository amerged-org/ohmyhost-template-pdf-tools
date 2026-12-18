import { useId, useRef, useState } from "react";
import type { DragEvent } from "react";

interface DropZoneProps {
  multiple: boolean;
  title: string;
  hint: string;
  busy: boolean;
  onFilesSelected: (files: FileList) => void;
  onCreateSample: () => void;
  sampleLabel: string;
}

export function DropZone({
  multiple,
  title,
  hint,
  busy,
  onFilesSelected,
  onCreateSample,
  sampleLabel,
}: DropZoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!dragging) setDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      onFilesSelected(event.dataTransfer.files);
    }
  };

  return (
    <div
      className={dragging ? "dropzone dropzone-active" : "dropzone"}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="application/pdf,.pdf"
        multiple={multiple}
        className="sr-only-input"
        onChange={(event) => {
          if (event.target.files && event.target.files.length > 0) {
            onFilesSelected(event.target.files);
            event.target.value = "";
          }
        }}
      />
      <p className="dropzone-title">{title}</p>
      <p className="dropzone-hint">{hint}</p>
      <div className="dropzone-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          Choose PDF{multiple ? "s" : ""}
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={onCreateSample}
        >
          {sampleLabel}
        </button>
      </div>
    </div>
  );
}
