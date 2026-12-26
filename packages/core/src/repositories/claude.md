# Repositories

Data access interfaces defining contracts for persistence.

## Pattern

Repository interfaces define CRUD operations without implementation details.

```typescript
export interface ThingRepository {
  findById(id: string): Promise<Thing | null>;
  findAll(): Promise<Thing[]>;
  create(input: CreateThingInput): Promise<Thing>;
  update(id: string, data: Partial<Thing>): Promise<Thing>;
  delete(id: string): Promise<void>;
}
```

## Rules

- Interfaces only; no implementations here
- All methods return Promises (async-first)
- `findById` returns `null` when not found (not undefined, not throw)
- `create` accepts input type, returns full entity
- `update` accepts partial data for flexibility
- `delete` returns void (idempotent)

## Implementations

Concrete implementations live outside this package:
- `@versado/storage` provides IndexedDB-based implementations
- `apps/api` queries PostgreSQL with Drizzle; for skill tracks it implements the ports in `src/learning/repositories.ts`

This separation allows swapping storage without changing business logic.

## Current Repositories

| Interface | Entity |
|-----------|--------|
| `FlashcardRepository` | `Flashcard` |
| `DeckRepository` | `Deck` |
| `CardProgressRepository` | `CardProgress`, with `findDueCards(deckId, userId, limit?)` |
