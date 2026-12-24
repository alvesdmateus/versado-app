import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";

export interface MarketplaceSearchBarProps {
  value: string;
  onChange: (value: string) => void;
}

export function MarketplaceSearchBar({ value, onChange }: MarketplaceSearchBarProps) {
  const { t } = useTranslation("community");

  return (
    <div className="mx-5 mt-3">
      <div className="flex items-center gap-2 rounded-full border border-neutral-200 bg-neutral-0 px-4 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-band-blue">
        <Search className="h-4 w-4 text-neutral-400" />
        <input
          type="search"
          aria-label={t("searchPlaceholder")}
          placeholder={t("searchPlaceholder")}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-neutral-900 outline-none placeholder:text-neutral-400"
        />
      </div>
    </div>
  );
}
