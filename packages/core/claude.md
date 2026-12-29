# @versado/core

Domain layer containing business logic, entities, and data contracts.

## Structure

```
src/
  entities/      # Domain models and factory functions
  repositories/  # Data access interfaces (contracts)
  services/      # Business logic orchestration
  learning/      # Skill tracks: types, progress rules, LearningService, in-memory repositories
  tracks.ts      # Legacy flashcard tracks
```

## Principles

- **Framework agnostic**: No React, no database drivers
- **Pure TypeScript**: Runs anywhere (browser, Node, Bun)
- **Dependency Inversion**: Services depend on repository interfaces

## Import Pattern

```typescript
// Full package
import { Flashcard, FlashcardService } from "@versado/core";

// Subpath (more specific)
import { Flashcard } from "@versado/core/entities";
import { FlashcardRepository } from "@versado/core/repositories";
```

## Adding New Domains

`learning/` keeps its types, ports and service together; a new domain of that size can do the same. Otherwise:

1. Create entity in `entities/`
2. Create repository interface in `repositories/`
3. Create service in `services/`
4. Export from respective `index.ts` files
