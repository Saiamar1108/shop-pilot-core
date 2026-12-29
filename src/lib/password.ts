/** What the server asks of a password, in the order people usually meet it. */
export const PASSWORD_RULES: Array<{ label: string; met: (password: string) => boolean }> = [
  { label: "8 characters or more", met: (password) => password.length >= 8 },
  { label: "A small letter", met: (password) => /[a-z]/.test(password) },
  { label: "A capital letter", met: (password) => /[A-Z]/.test(password) },
  { label: "A number", met: (password) => /[0-9]/.test(password) },
  { label: "A symbol, such as ! or @", met: (password) => /[!@#$%^&*(),.?":{}|<>]/.test(password) },
];

export const isStrong = (password: string) => PASSWORD_RULES.every((rule) => rule.met(password));
