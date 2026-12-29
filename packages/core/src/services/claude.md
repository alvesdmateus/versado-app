# Services

Business logic layer orchestrating operations on entities.

## Pattern

Services receive repository dependencies via constructor injection.

```typescript
export class ThingService {
  constructor(private readonly thingRepository: ThingRepository) {}

  async getThing(id: string): Promise<Thing | null> {
    return this.thingRepository.findById(id);
  }

  async createThing(input: CreateThingInput): Promise<Thing> {
    // Add business logic here (validation, events, etc.)
    return this.thingRepository.create(input);
  }
}
```

## Rules

- Constructor injection for dependencies
- Dependencies are `private readonly`
- Methods mirror repository but add business logic
- Throw domain errors for business rule violations
- Keep services focused; split when they grow

## When to Add Logic

Services are where you add:
- Validation beyond type checking
- Business rules and constraints
- Cross-entity operations
- Event emission
- Caching strategies

## Current Services

| Service | Repository | Purpose |
|---------|------------|---------|
| `DeckService` | `DeckRepository` | Deck CRUD operations |
| `FlashcardService` | `FlashcardRepository` | Flashcard CRUD operations |
| `StudyQueueService` | `CardProgressRepository`, `FlashcardRepository` | Next cards to study, SM-2 after a rating, deck counts |

The rules of skill tracks are in `src/learning/learning-service.ts`.
