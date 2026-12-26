import { z } from "zod";

/** An amount as people write it, 500.000 or 500000. Nothing counts as 0. */
export const rupiah = z
  .string()
  .trim()
  .regex(/^(\d{1,9}|\d{1,3}([.,]\d{3})+)?$/, { error: "invalid_amount" })
  .transform((value) => Number(value.replace(/\D/g, "")));
