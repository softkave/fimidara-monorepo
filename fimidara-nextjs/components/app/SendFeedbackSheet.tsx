"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export default function SendFeedbackSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, description }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(body.message || "Could not send feedback");
      setTitle("");
      setDescription("");
      setSent(true);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not send feedback");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full p-0 sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Send feedback</SheetTitle>
          <SheetDescription>Tell us what is working, what is broken, or what you would like to see next.</SheetDescription>
        </SheetHeader>
        {sent ? (
          <div className="p-4" role="status">
            Thanks for your feedback. We have received it.
            <Button type="button" className="mt-4 w-full" onClick={() => { setSent(false); onOpenChange(false); }}>Done</Button>
          </div>
        ) : (
        <form onSubmit={submit} className="flex flex-1 flex-col gap-4 p-4">
          <label className="flex flex-col gap-2">
            <span>Title</span>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} required />
          </label>
          <label className="flex flex-col gap-2">
            <span>Details</span>
            <Textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={5} maxLength={10_000} />
          </label>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <SheetFooter className="p-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting || !title.trim()}>{submitting ? "Sending…" : "Send feedback"}</Button>
          </SheetFooter>
        </form>
        )}
      </SheetContent>
    </Sheet>
  );
}
