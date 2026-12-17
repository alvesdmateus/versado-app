import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@versado/ui";
import "./fluent.css";

export type OriPose = "crown" | "endless" | "spark" | "offline" | "celebrate" | "sad";

/** Ori, the paper swallow. Decorative: the text beside it always says the same thing. */
export function OriArt({ pose, className }: { pose: OriPose; className?: string }) {
  return (
    <img
      src={`/images/fluent/ori-${pose}.webp`}
      alt=""
      width={640}
      height={640}
      draggable={false}
      className={cn("fluent-ori h-auto select-none", className)}
    />
  );
}

/** One scene per thing Fluent really unlocks (`feature-limits.ts`). */
const SLIDES = [
  { pose: "endless", features: ["unlimitedDecks", "unlimitedReviews"] },
  { pose: "spark", features: ["unlimitedAI"] },
  { pose: "offline", features: ["offlineSync"] },
] as const;

/** What Fluent adds, one scene at a time. It moves only when the learner swipes or taps a peg. */
export function FluentCarousel() {
  const { t } = useTranslation("billing");
  const track = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);

  function handleScroll() {
    const { scrollLeft, clientWidth } = track.current!;
    if (clientWidth > 0) setCurrent(Math.round(scrollLeft / clientWidth));
  }

  return (
    <section aria-label={t("checkout.includes")}>
      <ul ref={track} onScroll={handleScroll} className="fluent-slides flex snap-x snap-mandatory overflow-x-auto">
        {SLIDES.map(({ pose, features }) => (
          <li key={pose} className="w-full shrink-0 snap-center snap-always px-5 text-center">
            <OriArt pose={pose} className="mx-auto w-[min(44vw,23vh)] md:w-64 [@media(max-height:700px)]:w-[12vh]" />
            <p className="mt-2 flex min-h-12 flex-col justify-center text-base font-bold leading-snug md:text-lg">
              {features.map((feature) => (
                <span key={feature}>{t(`fluentFeatures.${feature}`)}</span>
              ))}
            </p>
          </li>
        ))}
      </ul>
      <div className="flex justify-center">
        {SLIDES.map(({ pose, features }, index) => (
          <button
            key={pose}
            type="button"
            aria-label={t(`fluentFeatures.${features[0]}`)}
            aria-current={index === current}
            onClick={() => track.current!.scrollTo({ left: index * track.current!.clientWidth })}
            className="group grid size-11 cursor-pointer [@media(max-height:700px)]:h-9 place-items-center focus-visible:outline-white!"
          >
            <span
              className={cn(
                "size-2 rounded-full transition-[background-color,scale] duration-150",
                index === current ? "scale-125 bg-white" : "bg-white/40 group-hover:bg-white/70"
              )}
            />
          </button>
        ))}
      </div>
    </section>
  );
}
