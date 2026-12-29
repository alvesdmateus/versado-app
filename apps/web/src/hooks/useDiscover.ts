import { useState, useEffect, useCallback, useRef } from "react";
import {
  socialApi,
  type FeedItem,
  type PopularDeck,
  type SuggestedCreator,
  type TrendingTag,
} from "@/lib/social-api";
import { useErrorNotification } from "@/contexts/ErrorNotificationContext";

interface DiscoverState {
  popularDecks: PopularDeck[];
  feedItems: FeedItem[];
  feedHasMore: boolean;
  /** The filter the items on screen came from: the chosen one, once its feed has arrived. */
  shownFilter: string;
  recommendations: PopularDeck[];
  suggestedCreators: SuggestedCreator[];
  trendingTags: TrendingTag[];
  followedUserIds: Set<string>;
  followedTags: Set<string>;
  isLoading: boolean;
  /** Nothing at all could be loaded, which is not the same as nothing to show. */
  failed: boolean;
}

export function useDiscover() {
  const [state, setState] = useState<DiscoverState>({
    popularDecks: [],
    feedItems: [],
    feedHasMore: false,
    shownFilter: "all",
    recommendations: [],
    suggestedCreators: [],
    trendingTags: [],
    followedUserIds: new Set(),
    followedTags: new Set(),
    isLoading: true,
    failed: false,
  });

  const [feedFilter, setFeedFilter] = useState("all");
  const [isLoadingMoreFeed, setIsLoadingMoreFeed] = useState(false);
  const { showErrorNotification } = useErrorNotification();
  const latest = useRef({ state, feedFilter });
  latest.current = { state, feedFilter };
  /** The newest thing asked of the feed: an older answer that arrives later is dropped. */
  const feedRequest = useRef(0);

  const load = useCallback(async () => {
    feedRequest.current++;
    setFeedFilter("all");
    setIsLoadingMoreFeed(false);
    setState((prev) => ({ ...prev, isLoading: true, failed: false }));
    const results = await Promise.allSettled([
      socialApi.getPopularDecks({ limit: 15 }),
      socialApi.getFeed({ limit: 10 }),
      socialApi.getRecommendations({ limit: 8 }),
      socialApi.getSuggestedCreators({ limit: 10 }),
      socialApi.getTrendingTags(),
      socialApi.getFollowing(),
    ]);

    const popularDecks =
      results[0].status === "fulfilled" ? results[0].value.decks : [];
    const feed =
      results[1].status === "fulfilled"
        ? results[1].value
        : { items: [], hasMore: false };
    // In a small catalogue the same decks lead both lists: a deck shown as popular is not shown again.
    const popularIds = new Set(popularDecks.map((d) => d.id));
    const recommendations =
      results[2].status === "fulfilled" ? results[2].value.decks.filter((d) => !popularIds.has(d.id)) : [];
    const suggestedCreators =
      results[3].status === "fulfilled" ? results[3].value.creators : [];
    const trendingTags =
      results[4].status === "fulfilled" ? results[4].value.tags : [];
    const following =
      results[5].status === "fulfilled"
        ? results[5].value
        : { users: [], tags: [] };

    setState({
      popularDecks,
      feedItems: feed.items,
      feedHasMore: feed.hasMore,
      shownFilter: "all",
      recommendations,
      suggestedCreators,
      trendingTags,
      followedUserIds: new Set(following.users.map((u) => u.id)),
      followedTags: new Set(following.tags.map((t) => t.tag)),
      isLoading: false,
      failed: results.every((r) => r.status === "rejected"),
    });
  }, []);

  useEffect(() => void load(), [load]);

  /** Shows the feed of another filter. If it cannot be loaded, the list and its filter stay as they were. */
  const changeFeedFilter = useCallback(
    async (filter: string) => {
      if (filter === latest.current.feedFilter) return;
      const id = ++feedRequest.current;
      setFeedFilter(filter);
      setIsLoadingMoreFeed(false);
      try {
        const feed = await socialApi.getFeed({ filter, limit: 10, offset: 0 });
        if (id === feedRequest.current) setState((prev) => ({ ...prev, feedItems: feed.items, feedHasMore: feed.hasMore, shownFilter: filter }));
      } catch (err) {
        if (id !== feedRequest.current) return;
        setFeedFilter(latest.current.state.shownFilter);
        showErrorNotification(err);
      }
    },
    [showErrorNotification]
  );

  const loadMoreFeed = useCallback(async () => {
    const { state, feedFilter } = latest.current;
    if (feedFilter !== state.shownFilter) return;
    const id = ++feedRequest.current;
    setIsLoadingMoreFeed(true);
    try {
      const more = await socialApi.getFeed({ filter: feedFilter, limit: 10, offset: state.feedItems.length });
      if (id === feedRequest.current) {
        setState((prev) => ({ ...prev, feedItems: [...prev.feedItems, ...more.items], feedHasMore: more.hasMore }));
      }
    } catch (err) {
      if (id === feedRequest.current) showErrorNotification(err);
    } finally {
      if (id === feedRequest.current) setIsLoadingMoreFeed(false);
    }
  }, [showErrorNotification]);

  /** Shows the change at once, and takes it back when the server refuses it. */
  const toggle = useCallback(
    async (key: "followedUserIds" | "followedTags", id: string, send: (follow: boolean) => Promise<unknown>) => {
      const follow = !latest.current.state[key].has(id);
      const show = (on: boolean) =>
        setState((prev) => {
          const next = new Set(prev[key]);
          if (on) next.add(id);
          else next.delete(id);
          return { ...prev, [key]: next };
        });
      show(follow);
      try {
        await send(follow);
      } catch (err) {
        show(!follow);
        showErrorNotification(err);
      }
    },
    [showErrorNotification]
  );

  const toggleFollowUser = useCallback(
    (userId: string) => toggle("followedUserIds", userId, (follow) => (follow ? socialApi.followUser(userId) : socialApi.unfollowUser(userId))),
    [toggle]
  );
  const toggleFollowTag = useCallback(
    (name: string) => {
      const tag = name.toLowerCase();
      return toggle("followedTags", tag, (follow) => (follow ? socialApi.followTag(tag) : socialApi.unfollowTag(tag)));
    },
    [toggle]
  );

  return {
    ...state,
    reload: load,
    feedFilter,
    setFeedFilter: changeFeedFilter,
    /** More of this filter, or the first of another one. */
    isLoadingFeed: isLoadingMoreFeed || feedFilter !== state.shownFilter,
    loadMoreFeed,
    toggleFollowUser,
    toggleFollowTag,
  };
}
