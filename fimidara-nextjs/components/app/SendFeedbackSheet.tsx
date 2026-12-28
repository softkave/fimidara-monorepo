"use client";

import { useToast } from "@/hooks/use-toast.ts";
import { useSubmitFeedback } from "@/lib/api/account/feedback.ts";
import { getUserFacingErrorMessage } from "@/lib/common/error.ts";
import {
  kFeedbackConstants,
  submitFeedbackSchema,
  SubmitFeedbackParams,
} from "@/lib/definitions/feedback.ts";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { MaybeScroll } from "../internal/maybe-scroll.tsx";
import { Button } from "../ui/button.tsx";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "../ui/form.tsx";
import { InputCounter } from "../ui/input-counter.tsx";
import { Input } from "../ui/input.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "../ui/sheet.tsx";
import { Textarea } from "../ui/textarea.tsx";
import { FormAlert } from "../utils/FormAlert.tsx";

const kDefaultValues: SubmitFeedbackParams = { title: "", description: "" };

export interface ISendFeedbackSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function SendFeedbackSheet(props: ISendFeedbackSheetProps) {
  const { open, onOpenChange } = props;
  const { toast } = useToast();
  const form = useForm<SubmitFeedbackParams>({
    resolver: zodResolver(submitFeedbackSchema),
    defaultValues: kDefaultValues,
  });
  const submitHook = useSubmitFeedback({
    showToast: false,
    onSuccess: () => {
      toast({
        title: "Feedback sent",
        description: "Thanks for your feedback. We have received it.",
      });
      form.reset(kDefaultValues);
      onOpenChange(false);
    },
  });

  const onSubmit = async (body: SubmitFeedbackParams) => {
    try {
      await submitHook.trigger(body);
    } catch {
      // Rendered by FormAlert.
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && !submitHook.isMutating) {
      submitHook.reset();
    }
    onOpenChange(nextOpen);
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent className="w-full max-w-[420px] p-0">
        <MaybeScroll>
          <SheetHeader className="p-6 space-y-2">
            <SheetTitle>Send Feedback</SheetTitle>
            <SheetDescription>
              Tell us what is working, what is broken, or what you would like to
              see next.
            </SheetDescription>
          </SheetHeader>
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className="space-y-4 p-6 pt-0"
            >
              <FormAlert
                error={
                  submitHook.error
                    ? getUserFacingErrorMessage(submitHook.error)
                    : undefined
                }
              />
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel required>Title</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        maxLength={kFeedbackConstants.maxTitleLength}
                        placeholder="Summarize your feedback"
                        autoComplete="off"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Details</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        value={field.value ?? ""}
                        maxLength={kFeedbackConstants.maxDescriptionLength}
                        placeholder="Share any details that would help us"
                        className="min-h-32"
                      />
                    </FormControl>
                    <InputCounter
                      count={field.value?.length || 0}
                      maxCount={kFeedbackConstants.maxDescriptionLength}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="!mt-8">
                <Button
                  type="submit"
                  loading={submitHook.isMutating}
                  className="w-full"
                >
                  Send Feedback
                </Button>
              </div>
            </form>
          </Form>
        </MaybeScroll>
      </SheetContent>
    </Sheet>
  );
}
