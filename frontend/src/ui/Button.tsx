import type { ButtonHTMLAttributes } from "react";
import styles from "./Button.module.css";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "outline";
  fullWidth?: boolean;
}

export function Button({ variant = "primary", fullWidth = false, className, type = "button", ...rest }: ButtonProps) {
  const classes = [styles.button, className].filter(Boolean).join(" ");
  return (
    <button
      type={type}
      className={classes}
      data-variant={variant}
      data-full-width={fullWidth}
      {...rest}
    />
  );
}
