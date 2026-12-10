"use client";

import { useState, type ComponentType, type SVGProps } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";

import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { EyeIcon, EyeOffIcon } from "@/components/ui/icons";
import {
  InputGroup,
  InputGroupIcon,
  InputGroupInput,
} from "@/components/ui/input-group";

type AuthTextFieldProps = {
  /** Must be unique on the page; the input's name comes from `registration`. */
  id: string;
  /** For screen readers; the field itself shows `placeholder` (Clearlook's form, 2026-12-10). */
  label: string;
  placeholder: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  type?: "text" | "email" | "password";
  autoComplete: string;
  registration: UseFormRegisterReturn;
  description?: string;
  error?: string;
};

/**
 * A sign-in field in Clearlook's shape: a 36 px box with its icon and a placeholder, the label kept
 * for screen readers; a password gets an eye to show it. Its hint or error sits under it, wired for
 * screen readers.
 */
export function AuthTextField({
  id,
  label,
  placeholder,
  icon: Icon,
  type = "text",
  autoComplete,
  registration,
  description,
  error,
}: AuthTextFieldProps) {
  const [shown, setShown] = useState(false);
  const hintId = error ? `${id}-error` : description ? `${id}-hint` : undefined;
  const password = type === "password";
  return (
    <Field data-invalid={error ? true : undefined} className="gap-1.5">
      <FieldLabel htmlFor={id} className="sr-only">
        {label}
      </FieldLabel>
      <InputGroup className="h-9 rounded-md text-type-body-large font-normal">
        <InputGroupIcon>
          <Icon />
        </InputGroupIcon>
        <InputGroupInput
          id={id}
          type={password && shown ? "text" : type}
          autoComplete={autoComplete}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={hintId}
          {...registration}
        />
        {password ? (
          <button
            type="button"
            onClick={() => setShown((on) => !on)}
            aria-label={shown ? "Hide password" : "Show password"}
            aria-pressed={shown}
            className="mr-1 flex size-7 shrink-0 items-center justify-center self-center rounded-sm text-caption-1 transition-colors duration-150 ease-out outline-none hover:text-body focus-visible:ring-2 focus-visible:ring-ring"
          >
            {shown ? (
              <EyeOffIcon aria-hidden className="size-3.5" />
            ) : (
              <EyeIcon aria-hidden className="size-3.5" />
            )}
          </button>
        ) : null}
      </InputGroup>
      {error ? (
        <FieldError id={hintId}>{error}</FieldError>
      ) : description ? (
        <FieldDescription id={hintId}>{description}</FieldDescription>
      ) : null}
    </Field>
  );
}
