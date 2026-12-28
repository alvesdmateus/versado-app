import type { LearningRepositories } from "./repositories";
import type {
  ChapterWithModules,
  LearningModule,
  LearningTrack,
  ModuleProgress,
  ModuleStage,
  ModuleWithStatus,
  TrackSummary,
} from "./types";
import {
  advanceStage,
  applyModuleReview,
  completeModule,
  isReviewDue,
  nextModule,
  recordPrediction,
  resolveModuleStatuses,
} from "./progress";
import { understandSubject, type UnderstoodSubject } from "./mastery";
import { interleaveChecks } from "./review-queue";

export class LearningError extends Error {
  constructor(
    public readonly kind: "not_found" | "locked" | "invalid" | "conflict",
    message: string
  ) {
    super(message);
    this.name = "LearningError";
  }
}

export interface DueReview {
  module: LearningModule;
  progress: ModuleProgress;
}

export interface ReviewQueue {
  /** Checks due now, interleaved across chapters. */
  reviews: DueReview[];
  /** When the next check that is not due yet comes back; null when none is scheduled. */
  nextReviewAt: Date | null;
}

export class LearningService {
  constructor(private readonly repos: LearningRepositories) {}

  async listTracks(userId: string, now = new Date()): Promise<TrackSummary[]> {
    const tracks = await this.repos.tracks.listPublished();
    const due = await this.repos.progress.listDue(userId, now);
    const dueIds = new Set(due.map((p) => p.moduleId));

    return Promise.all(
      tracks.map(async (track) => {
        const { chapters, modules } = await this.publishedContent(track.id);
        const progress = await this.repos.progress.listForUser(
          userId,
          modules.map((m) => m.id)
        );
        return this.summarize(track, resolveModuleStatuses(modules, progress, chapters), dueIds, chapters.length);
      })
    );
  }

  async getTrack(
    userId: string,
    trackId: string,
    now = new Date()
  ): Promise<{ track: TrackSummary; modules: ModuleWithStatus[]; chapters: ChapterWithModules[] }> {
    const track = await this.repos.tracks.findById(trackId);
    if (!track || track.status !== "published") {
      throw new LearningError("not_found", "Track not found");
    }
    const { chapters, modules } = await this.publishedContent(trackId);
    const progress = await this.repos.progress.listForUser(
      userId,
      modules.map((m) => m.id)
    );
    const withStatus = resolveModuleStatuses(modules, progress, chapters);
    const due = await this.repos.progress.listDue(userId, now);
    return {
      track: this.summarize(track, withStatus, new Set(due.map((p) => p.moduleId)), chapters.length),
      modules: withStatus,
      chapters: chapters.map((chapter) => {
        const chapterModules = withStatus.filter((m) => m.chapterId === chapter.id);
        return {
          ...chapter,
          modules: chapterModules,
          completedCount: chapterModules.filter((m) => m.progressStatus === "completed").length,
          moduleCount: chapterModules.length,
        };
      }),
    };
  }

  async getModule(userId: string, moduleId: string): Promise<ModuleWithStatus> {
    const module = await this.repos.modules.findById(moduleId);
    if (!module || module.status !== "published") {
      throw new LearningError("not_found", "Module not found");
    }
    const { modules } = await this.getTrack(userId, module.trackId);
    const resolved = modules.find((m) => m.id === moduleId);
    if (!resolved) throw new LearningError("not_found", "Module not found");
    if (resolved.progressStatus === "locked") {
      throw new LearningError("locked", "Complete the previous modules first");
    }
    return resolved;
  }

  async updateProgress(
    userId: string,
    moduleId: string,
    input: { stage: ModuleStage; predictionAttempt?: { correct: boolean; number?: number }; completed?: boolean },
    now = new Date()
  ): Promise<ModuleProgress> {
    await this.getModule(userId, moduleId); // 404 / 403 for missing or locked modules

    // Read-modify-write under the repository's row lock: two requests for the same module
    // (two tabs, a retry) never both start from the same snapshot and overwrite each other.
    return this.repos.progress.update(userId, moduleId, (current) => {
      let progress = current;
      if (input.predictionAttempt) {
        progress = recordPrediction(progress, input.predictionAttempt.correct, input.predictionAttempt.number);
      }
      // The prediction gate is mandatory: without a correct prediction the stage pointer stops
      // at 3, so a lost prediction request can never strand the learner past the gate.
      const reachable: ModuleStage = progress.predictionCorrect > 0 ? input.stage : (Math.min(input.stage, 3) as ModuleStage);
      progress = advanceStage(progress, reachable);
      if (input.completed) {
        if (progress.predictionCorrect === 0) {
          throw new LearningError("invalid", "A correct prediction is required before completing");
        }
        progress = completeModule(progress, now);
      }
      return { ...progress, updatedAt: now };
    });
  }

  /** The learner's review session: what is due now, and when the next check after that comes back. */
  async getReviewQueue(userId: string, now = new Date()): Promise<ReviewQueue> {
    const scheduled = (await this.repos.progress.listForUser(userId))
      .filter((p) => p.completedAt && p.nextReviewAt)
      .sort((a, b) => a.nextReviewAt!.getTime() - b.nextReviewAt!.getTime());
    if (scheduled.length === 0) return { reviews: [], nextReviewAt: null };
    const published = await this.publishedModules();
    const reviews: DueReview[] = [];
    let nextReviewAt: Date | null = null;
    for (const progress of scheduled) {
      const module = published.get(progress.moduleId);
      if (!module) continue;
      if (isReviewDue(progress, now)) {
        reviews.push({ module, progress });
      } else {
        nextReviewAt = progress.nextReviewAt;
        break;
      }
    }
    return { reviews: interleaveChecks(reviews), nextReviewAt };
  }

  async listDueReviews(userId: string, now = new Date()): Promise<DueReview[]> {
    return (await this.getReviewQueue(userId, now)).reviews;
  }

  /** How well the learner understands every published subject, by chapter and lesson (`mastery.ts`). */
  async getUnderstanding(userId: string, now = new Date()): Promise<UnderstoodSubject[]> {
    const [tracks, progress] = await Promise.all([this.repos.tracks.listPublished(), this.repos.progress.listForUser(userId)]);
    return Promise.all(
      tracks.map(async (track) => {
        const { chapters, modules } = await this.publishedContent(track.id);
        return understandSubject(track, chapters, resolveModuleStatuses(modules, progress, chapters), now);
      })
    );
  }

  async submitReview(
    userId: string,
    moduleId: string,
    input: { correct: boolean; attempts: number },
    now = new Date()
  ): Promise<ModuleProgress> {
    return this.repos.progress.update(userId, moduleId, (progress, existed) => {
      if (!existed || !progress.completedAt) {
        throw new LearningError("invalid", "Module has not been completed yet");
      }
      // Only a due check counts. A second submit of the same check (double tap, retry, a
      // second tab) finds it already rescheduled and is rejected instead of applied twice.
      if (!progress.nextReviewAt || progress.nextReviewAt > now) {
        throw new LearningError("conflict", "This review is not due");
      }
      return applyModuleReview(progress, input.correct, input.attempts, now);
    });
  }

  /** Every module a learner can reach, by id: published, in a published chapter of a published track. */
  private async publishedModules(): Promise<Map<string, LearningModule>> {
    const tracks = await this.repos.tracks.listPublished();
    const contents = await Promise.all(tracks.map((t) => this.publishedContent(t.id)));
    return new Map(contents.flatMap((c) => c.modules).map((m) => [m.id, m]));
  }

  private async publishedContent(trackId: string) {
    const [chapters, modules] = await Promise.all([
      this.repos.chapters.listByTrack(trackId),
      this.repos.modules.listByTrack(trackId),
    ]);
    const chapterIds = new Set(chapters.map((c) => c.id));
    return {
      chapters: chapters.sort((a, b) => a.position - b.position),
      modules: modules.filter((m) => chapterIds.has(m.chapterId)),
    };
  }

  private summarize(
    track: LearningTrack,
    modules: ModuleWithStatus[],
    dueIds: Set<string>,
    chapterCount: number
  ): TrackSummary {
    return {
      ...track,
      chapterCount,
      moduleCount: modules.length,
      completedCount: modules.filter((m) => m.progressStatus === "completed").length,
      nextModuleId: nextModule(modules)?.id ?? null,
      dueReviewCount: modules.filter((m) => dueIds.has(m.id)).length,
    };
  }
}
