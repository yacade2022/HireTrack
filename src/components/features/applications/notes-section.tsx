"use client";

import { LoaderCircle, Trash2 } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { TextareaField } from "@/components/features/forms/textarea-field";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { createNoteSchema } from "@/schemas/application";
import { callAction } from "@/lib/call-action";
import { addNoteAction, deleteNoteAction } from "@/server/actions/application-actions";

type Note = { id: string; content: string; createdAt: Date };

export function NotesSection({ applicationId, notes }: { applicationId: string; notes: Note[] }) {
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isAdding, startAdding] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Same schema as the server: instant feedback, but the server still re-validates.
    const parsed = createNoteSchema.safeParse({ applicationId, content });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid note.");
      return;
    }
    setError(null);
    startAdding(async () => {
      const result = await callAction(() => addNoteAction(parsed.data));
      if (!result.ok) {
        setError(result.error.fieldErrors?.content?.[0] ?? result.error.message);
        return;
      }
      setContent("");
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={handleSubmit} className="flex flex-col gap-2" noValidate>
        <TextareaField
          id="new-note"
          label="Add a note"
          hideLabel
          rows={3}
          placeholder="Interview feedback, contact person, next steps…"
          value={content}
          onChange={(event) => setContent(event.target.value)}
          error={error ?? undefined}
        />
        <Button type="submit" className="self-end" disabled={isAdding}>
          {isAdding ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
          Add note
        </Button>
      </form>

      {notes.length === 0 ? (
        <p className="text-sm text-muted-foreground">No notes yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {notes.map((note) => (
            <NoteItem key={note.id} note={note} />
          ))}
        </ul>
      )}
    </div>
  );
}

function NoteItem({ note }: { note: Note }) {
  const [isDeleting, startDeleting] = useTransition();
  const date = formatDateTime(note.createdAt);

  function handleDelete() {
    startDeleting(async () => {
      const result = await callAction(() => deleteNoteAction(note.id));
      if (!result.ok) toast.error(result.error.message);
    });
  }

  return (
    <li className="flex gap-3 rounded-lg border p-3" aria-busy={isDeleting}>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm wrap-anywhere whitespace-pre-wrap">{note.content}</p>
        <p className="text-xs text-muted-foreground">
          <time dateTime={note.createdAt.toISOString()}>{date}</time>
        </p>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={handleDelete}
        disabled={isDeleting}
        aria-label={`Delete note from ${date}`}
      >
        {isDeleting ? (
          <LoaderCircle className="animate-spin" aria-hidden />
        ) : (
          <Trash2 aria-hidden />
        )}
      </Button>
    </li>
  );
}
