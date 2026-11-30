import { Fragment } from "react";

/**
 * `text` with `label` kept on one line when it fits, so "Class 11-B" never breaks at its hyphen.
 * A label longer than the line wraps between its words only.
 */
export function UnbrokenLabel({
  text,
  label,
}: {
  text: string;
  label: string;
}) {
  const at = text.indexOf(label);
  if (at === -1) return text;

  return (
    <>
      {text.slice(0, at)}
      <span className="inline-block">
        {label.split(" ").map((word, index) => (
          <Fragment key={index}>
            {index > 0 && " "}
            <span className="whitespace-nowrap">{word}</span>
          </Fragment>
        ))}
      </span>
      {text.slice(at + label.length)}
    </>
  );
}
