import type { ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronLeft } from "lucide-react";
import { IconButton, cn } from "@versado/ui";

interface PageHeaderProps {
  /** The page's name. Leave it out when the page opens with its own large title. */
  title?: string;
  /** Where the back button leads; a tab's first page has none. */
  backTo?: string;
  /** At most one action. */
  action?: ReactNode;
}

/** The 56px bar every flashcard screen starts with. */
export function PageHeader({ title, backTo, action }: PageHeaderProps) {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  return (
    <header className="border-b border-gb-seam">
      {/* With large text the action drops under the title rather than squeezing it */}
      <div className="mx-auto flex min-h-14 max-w-xl flex-wrap items-center px-5 py-1">
        {backTo && (
          <IconButton aria-label={t("actions.back")} className="-ml-3" onClick={() => navigate(backTo)}>
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </IconButton>
        )}
        {title && <h1 className="min-w-0 text-lg font-extrabold tracking-tight wrap-break-word">{title}</h1>}
        {action && <div className="-mr-3 ml-auto pl-2">{action}</div>}
      </div>
    </header>
  );
}

/** The page the learner came from, when a list sent them here; otherwise the Flashcards tab. */
export function useCameFrom(): string {
  const { state } = useLocation() as { state: { from?: string } | null };
  return state?.from ?? "/flashcards";
}

/** Column shared by the flashcard screens: one width, one gutter, room above the tab bar. */
export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto max-w-xl px-5 pb-10", className)}>{children}</div>;
}
