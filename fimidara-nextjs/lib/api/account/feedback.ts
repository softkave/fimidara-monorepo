import { OwnError } from "@/lib/common/error.ts";
import {
  SubmitFeedbackParams,
  SubmitFeedbackResult,
} from "@/lib/definitions/feedback.ts";
import useSWRMutation from "swr/mutation";
import { getUserToken } from "../fimidaraEndpoints.ts";
import { kAccountApiKeys } from "../keys.ts";
import {
  handleResponse,
  IUseMutationHandlerOpts,
  useMutationHandler,
} from "../utils.ts";

async function submitFeedback(
  url: string,
  params: { arg: SubmitFeedbackParams },
) {
  const token = await getUserToken();
  const jwtToken = typeof token === "string" ? token : token?.getBearerToken();
  if (!jwtToken) {
    throw new OwnError("Sign in to send feedback");
  }

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${jwtToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(params.arg),
  });

  return await handleResponse<SubmitFeedbackResult>(res);
}

export function useSubmitFeedback(
  opts: IUseMutationHandlerOpts<typeof submitFeedback> = {},
) {
  const mutationHandler = useMutationHandler(submitFeedback, opts);

  const { trigger, data, error, isMutating, reset } = useSWRMutation(
    kAccountApiKeys.feedback,
    mutationHandler,
  );

  return { trigger, data, error, isMutating, reset };
}
