/** Product-spec wording for the join flow, kept here until joining is built. */
export const JOIN_CLASS_COPY = {
  joined: (className: string) => `You've joined ${className}.`,
  codeNotFound: "I couldn't find that class. Check the code with your teacher.",
} as const;
