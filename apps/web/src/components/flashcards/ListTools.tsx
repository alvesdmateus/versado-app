import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { SlidersHorizontal, Search, X } from "lucide-react";
import { IconButton, Input } from "@versado/ui";

interface ListToolsProps {
  searchLabel: string;
  search: string;
  onSearch: (value: string) => void;
  /** Something is left out of the list, so the button says so. */
  filterOn?: boolean;
  /** Sort and filter controls, folded away behind one button. Leave out for a short list. */
  options?: ReactNode;
  /** One button beside the field. */
  action?: ReactNode;
}

/** Search, with sorting and filters one tap away: they open in place, above the list they change. */
export function ListTools({ searchLabel, search, onSearch, filterOn = false, options, action }: ListToolsProps) {
  const { t } = useTranslation("flashcards");
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div>
      {/* With large text the field takes its own line */}
      <div className="flex flex-wrap gap-2">
        <div className="min-w-0 flex-1 basis-48">
          <Input
            type="text"
            role="searchbox"
            enterKeyHint="search"
            autoComplete="off"
            aria-label={searchLabel}
            placeholder={searchLabel}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            leftElement={<Search className="h-4 w-4" />}
            rightElement={
              search && (
                <IconButton aria-label={t("list.clear")} className="-mr-2.5" onClick={() => onSearch("")}>
                  <X className="h-4 w-4" aria-hidden />
                </IconButton>
              )
            }
          />
        </div>
        {options && (
          <IconButton
            bordered
            aria-label={t(filterOn ? "list.filterOn" : "list.options")}
            aria-expanded={open}
            aria-controls={panelId}
            className="relative h-12 w-12 aria-expanded:border-gb-ink"
            onClick={() => setOpen(!open)}
          >
            <SlidersHorizontal className="h-5 w-5" aria-hidden />
            {filterOn && <span aria-hidden className="absolute right-2 top-2 h-2 w-2 rounded-full bg-gb-ink" />}
          </IconButton>
        )}
        {action}
      </div>
      {options && (
        <div id={panelId} hidden={!open} className="mt-3 flex flex-col gap-4 border-b border-gb-seam pb-5">
          {options}
        </div>
      )}
    </div>
  );
}

/** A native select drawn as the shared field: on a phone it opens the system's own list. */
export function SortField<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: ReadonlyArray<{ value: T; label: string }>;
}) {
  const { t } = useTranslation("flashcards");
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {t("list.sortBy")}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="min-h-12 w-full rounded-control border border-gb-edge bg-gb-panel px-3 text-base text-gb-ink transition-colors hover:border-gb-mute"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** A named set of filter chips. */
export function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="mb-1.5 text-sm font-semibold">
        {label}
      </p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
