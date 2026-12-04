import Link from "@/components/ui/fixture-link";
import { Fragment } from "react";
import Image from "@/components/ui/figma-image";

import { DownArrowIcon, UpArrowIcon } from "@/components/icons";
import type { QnaItem, QnaTextSegment } from "@/types/qna";

type QnaAccordionProps = {
  readonly items: readonly QnaItem[];
  readonly initialOpen?: boolean;
  readonly preview?: boolean;
};

export function QnaAccordion({ items, initialOpen = false, preview = false }: QnaAccordionProps) {
  return (
    <div className="flex flex-col gap-4">
      {items.map((item, itemIndex) => (
        <details className="group" key={item.question} open={initialOpen}>
          <summary className="flex min-h-20 cursor-pointer list-none items-center justify-between gap-4 rounded-[20px] p-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-400 [&::-webkit-details-marker]:hidden">
            <span className="flex min-w-0 items-center gap-4">
              <Image
                alt=""
                aria-hidden
                className="size-8 shrink-0"
                height={32}
                src="/icon/24dp/question.svg"
                width={32}
              />
              <span className="whitespace-pre-wrap type-heading-7 text-grayscale-900">
                {item.question}
              </span>
            </span>

            <DownArrowIcon
              aria-hidden
              className="size-8 shrink-0 text-grayscale-700 group-open:hidden"
              focusable="false"
            />
            <UpArrowIcon
              aria-hidden
              className="hidden size-8 shrink-0 text-grayscale-700 group-open:block"
              focusable="false"
            />
          </summary>

          <div className={`mt-4 flex min-h-[73px] items-center rounded-[20px] bg-grayscale-50 px-6 ${itemIndex < 3 ? "py-2" : "py-6"}`}>
            <div className="type-heading-10 leading-[25px] text-grayscale-800">
              {item.answer.paragraphs.map((paragraph, index) => (
                <p key={index}>
                  <QnaText segments={paragraph} preview={preview} />
                </p>
              ))}

              {item.answer.listItems ? (
                <ul className="mt-[25px] list-disc space-y-2.5 pl-[26px]">
                  {item.answer.listItems.map((listItem, index) => (
                    <li key={index}>
                      <QnaText segments={listItem} preview={preview} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        </details>
      ))}
    </div>
  );
}

type QnaTextProps = {
  readonly segments: readonly QnaTextSegment[];
  readonly preview?: boolean;
};

function QnaText({ segments, preview }: QnaTextProps) {
  return segments.map((segment, index) => {
    const className = [
      segment.emphasis ? "font-bold" : "",
      segment.underline ? "underline" : "",
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <Fragment key={`${segment.text}-${index}`}>
        {segment.underline && segment.text.includes("알림 설정") ? <Link className={className} href={preview ? "/preview/my/settings/notifications" : "/my/settings/notifications"}>{segment.text}</Link> : className ? <span className={className}>{segment.text}</span> : segment.text}
      </Fragment>
    );
  });
}
