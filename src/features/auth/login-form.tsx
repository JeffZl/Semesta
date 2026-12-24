"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { login } from "./actions";
import { isAuthError, loginSchema, type LoginInput } from "./schemas";

export function LoginForm() {
  const t = useTranslations("login");
  const errors = useTranslations("errors.auth");
  const id = useId();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors: fieldErrors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

  const submit = handleSubmit(async (values) => {
    const result = await login(values);
    if (result && !result.ok) setError("root", { message: result.code });
  });

  const text = (code: string | undefined) => (isAuthError(code) ? errors(code) : null);
  const emailError = text(fieldErrors.email?.message);
  const passwordError = text(fieldErrors.password?.message);

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-email`} className="text-sm font-medium">
          {t("email")}
        </label>
        <Input
          id={`${id}-email`}
          type="email"
          autoComplete="username"
          aria-invalid={Boolean(emailError)}
          aria-describedby={`${id}-email-error`}
          {...register("email")}
        />
        <p id={`${id}-email-error`} className="text-sm text-destructive empty:hidden">
          {emailError}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-password`} className="text-sm font-medium">
          {t("password")}
        </label>
        <Input
          id={`${id}-password`}
          type="password"
          autoComplete="current-password"
          aria-invalid={Boolean(passwordError)}
          aria-describedby={`${id}-password-error`}
          {...register("password")}
        />
        <p id={`${id}-password-error`} className="text-sm text-destructive empty:hidden">
          {passwordError}
        </p>
      </div>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {text(fieldErrors.root?.message)}
      </p>
      <Button type="submit" variant="outline" disabled={isSubmitting}>
        {t("submit")}
      </Button>
    </form>
  );
}
