import { useTranslation } from "react-i18next";
import type { TrendingTag } from "@/lib/social-api";
import { SectionHeader } from "./SectionHeader";

interface TrendingTagsSectionProps {
  tags: TrendingTag[];
  followedTags: Set<string>;
  onToggleTag: (tag: string) => void;
}

export function TrendingTagsSection({
  tags,
  followedTags,
  onToggleTag,
}: TrendingTagsSectionProps) {
  const { t } = useTranslation("home");

  if (tags.length === 0) return null;

  return (
    <section className="mt-6">
      <SectionHeader title={t("trendingTopics")} />
      <div className="scrollbar-hide mt-1.5 flex gap-2 overflow-x-auto px-5 py-1.5">
        {tags.map((tag) => {
          const isFollowed = followedTags.has(tag.tag.toLowerCase());
          return (
            <button
              key={tag.tag}
              type="button"
              aria-pressed={isFollowed}
              onClick={() => onToggleTag(tag.tag)}
              className={`relative before:absolute before:inset-x-0 before:-inset-y-1.5 min-w-11 flex-shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition-all ${
                isFollowed
                  ? "bg-primary-500 text-white"
                  : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
              }`}
            >
              #{tag.tag}
            </button>
          );
        })}
      </div>
    </section>
  );
}
