"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { buttonClasses, type ButtonSize, type ButtonVariant } from "./button";

export type { ActionResult } from "@/lib/action-result";
import type { ActionResult } from "@/lib/action-result";

const INITIAL_ACTION_RESULT: ActionResult = { ok: true, message: "" };

export function SubmitButton({
  children,
  pendingLabel = "Enregistrement…",
  variant = "primary",
  size = "md",
  className = "",
  name,
  value,
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending} aria-disabled={pending} className={buttonClasses(variant, size, className)}>
      {pending ? pendingLabel : children}
    </button>
  );
}

/**
 * Form bound to a server action returning an ActionResult. Shows the message
 * in a live region and passes field errors to the render function.
 */
export function ActionForm({
  action,
  children,
  className = "",
  resetOnSuccess = false,
}: {
  action: (state: ActionResult, formData: FormData) => Promise<ActionResult>;
  children: ReactNode | ((state: ActionResult) => ReactNode);
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(action, INITIAL_ACTION_RESULT);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnSuccess && state.ok && state.message) formRef.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form ref={formRef} action={formAction} className={className} noValidate={false}>
      {typeof children === "function" ? children(state) : children}
      <p aria-live="polite" className={`text-sm ${state.message ? "mt-3" : ""} ${state.ok ? "text-positive" : "text-danger"}`}>
        {state.message}
      </p>
    </form>
  );
}

/** Submit button that asks for confirmation before an irreversible action. */
export function ConfirmSubmit({
  children,
  confirmMessage,
  variant = "danger",
  size = "sm",
}: {
  children: ReactNode;
  confirmMessage: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={buttonClasses(variant, size)}
      onClick={(event) => {
        if (!window.confirm(confirmMessage)) event.preventDefault();
      }}
    >
      {pending ? "Traitement…" : children}
    </button>
  );
}
