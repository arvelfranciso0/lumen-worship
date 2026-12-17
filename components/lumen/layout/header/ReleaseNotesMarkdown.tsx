"use client";

import dynamic from "next/dynamic";
import type { AnchorHTMLAttributes } from "react";

// Links in the notes open in the browser, never in place of Lumen.
const RELEASE_NOTE_PARTS = {
  a: ({ href, children }: AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>
  ),
};

// Lazy-loads react-markdown only when the release-notes popover opens.
export const ReleaseNotesMarkdown = dynamic(
  () =>
    Promise.all([import("react-markdown"), import("remark-gfm")]).then(
      ([reactMarkdownModule, remarkGfmModule]) => {
        function ReleaseNotesMarkdownComponent({ children }: { children: string }) {
          const ReactMarkdown = reactMarkdownModule.default;
          return <ReactMarkdown remarkPlugins={[remarkGfmModule.default]} components={RELEASE_NOTE_PARTS}>{children}</ReactMarkdown>;
        }
        return ReleaseNotesMarkdownComponent;
      }
    ),
  { ssr: false }
);
