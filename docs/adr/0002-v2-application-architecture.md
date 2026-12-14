# 0002. V2 application architecture and reuse boundary

**Status:** Accepted

## Decision

Build V2 as a separate application using a modular monolith: a Next.js/React/TypeScript frontend and one FastAPI backend, backed by SQLite for the MVP. Organize backend modules by feature and keep data ownership explicit within the application. Keep the frontend/backend boundary simple and expose only the actions required by the accepted S05 MVP. Do not add an API gateway.

Reuse the V1 frontend, framework, visual assets/system, and existing screens as the starting point. V2 is a separate application and does not inherit V1's service topology or imply that V1 is being replaced. Review API contracts before carrying them over; reuse UI materials and screens across the existing inventory.

## Rationale and alternatives

- **SQLite relational storage** supports the MVP's connected entities, joins, integrity constraints, and transactions without a separate database service. A document store makes related data and cross-entity integrity harder to query consistently.
- **PostgreSQL** is a reasonable later option for concurrent multi-user deployment, but adds a server and operational setup not needed for the local MVP. Revisit when deployment/concurrency requirements are known.
- **Networked service architecture** would create deployment, authentication, and service-to-service contracts before the MVP needs independent scaling or ownership. Keep a modular monolith until a concrete requirement justifies service extraction.
- **Frontend-only mock state** would not provide backend-owned rules or durable relational behavior. Retain fixtures as the explicit offline/demo mode, while keeping the backend as the owner of application state when used.
- **An API gateway** adds another hop and configuration surface without multiple independently deployed APIs. The frontend calls the FastAPI application directly.

## Boundaries

- Feature modules own their application rules and persistence access; other modules use explicit internal interfaces rather than reaching into another module's tables.
- The API exposes only required user actions and data for S05. Do not reproduce every V1 endpoint or construct a generic CRUD surface.
- Use a configurable frontend API base/port and a configurable backend port for local development. No fixed V1 port is required by this decision; choose defaults in implementation documentation.
- The data model, deployment environment, authentication model, and migration policy need concrete accepted specs before production use.

## Consequences

The MVP can be run and reasoned about as one application while retaining module ownership. Moving from SQLite to PostgreSQL can be considered behind persistence boundaries if a real operational need emerges. This decision does not authorize production data, external integrations, a field pilot, or payouts.
