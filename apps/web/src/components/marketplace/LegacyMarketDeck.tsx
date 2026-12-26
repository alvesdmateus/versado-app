import { Navigate, useParams } from "react-router";

/** A shared deck's address from when they lived at /market. */
export function LegacyMarketDeck() {
  const { deckId = "" } = useParams();
  return <Navigate to={`/community/${encodeURIComponent(deckId)}`} replace />;
}
