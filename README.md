<div align="center">

# CarePrep

**AI-powered clinical readiness platform for skilled nursing facilities**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=next.js&logoColor=white)](https://nextjs.org/)
[![Fastify](https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white)](https://fastify.dev/)
[![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)
[![AWS CDK](https://img.shields.io/badge/AWS_CDK-v2-FF9900?logo=amazon-aws&logoColor=white)](https://aws.amazon.com/cdk/)
[![License](https://img.shields.io/badge/License-Proprietary-red)](./LICENSE)

</div>

---

## What It Does

CarePrep helps **skilled nursing facilities (SNFs)** prepare patients for hospital transfers and admissions faster and more safely. Nurses use it to:

- **Run adaptive checklists** — AI-augmented clinical checklists that adapt to patient complaints and acuity
- **Generate shift summaries** — LLM-powered synthesis of patient status, vitals, and readiness into structured handoff reports
- **Track readiness scores** — real-time patient readiness scoring based on completed assessments
- **Manage patient rosters** — facility-scoped patient management with role-based access
- **Audit everything** — full audit trail for compliance and PHI accountability

The platform is designed for **bedside nurses and charge nurses** working under time pressure. Speed and clarity matter more than feature count.

---

## Architecture

```
careprep/
├── apps/
│   ├── api/          Fastify 5 REST API (ESM, TypeScript)
│   └── web/          Next.js 15 frontend (App Router, React 19)
├── packages/
│   ├── db/           Prisma 6 ORM + PostgreSQL schemas & migrations
│   ├── shared/       Shared types, schemas, error classes
│   ├── config/       Shared ESLint, Vitest, and TypeScript configs
│   └── ui/           Shared UI component library (Radix + Tailwind)
├── infra/            AWS CDK v2 infrastructure (RDS, ElastiCache, Secrets Manager, KMS)
└── docker-compose.yml  Local PostgreSQL 16 + Redis 7
```

**Monorepo** managed with [Turborepo](https://turbo.build/) and [pnpm workspaces](https://pnpm.io/).

---

## Key Technical Decisions

| Area | Choice | Why |
|------|--------|-----|
| **API** | Fastify 5 (ESM) | Performance-critical clinical workflows; plugin architecture for rate limiting, PHI encryption, audit logging |
| **Frontend** | Next.js 15 + React 19 | App Router for nested layouts; server components for PHI-safe rendering |
| **Database** | PostgreSQL 16 + Prisma 6 | Full-text search, JSONB, multi-tenant scoping via Prisma middleware |
| **Cache** | Redis 7 | Session management, rate limiting, token denylist |
| **Auth** | JWT + RBAC + device trust | Role-based access (Nurse, Charge Nurse, Facility Admin, Super Admin) with refresh token rotation and device fingerprinting |
| **LLM** | OpenAI Responses API (GPT-4.1-mini / GPT-5.4-nano) | Checklist augmentation, clinical summary synthesis, shift handoff generation. Deterministic fallback when AI is disabled |
| **PHI Security** | AES-256-GCM envelope encryption | All PHI encrypted at rest via application-layer encryption. Key rotation supported. KMS-backed in production |
| **Infra** | AWS CDK v2 | Secrets Manager, KMS key rotation, RDS, ElastiCache — all infrastructure as code |
| **Testing** | Vitest + React Testing Library | Unit + integration tests across API modules, shared packages, and frontend containers |

---

## AI Features

CarePrep uses LLMs in three controlled, backend-only surfaces:

1. **Checklist Augmentation** — Dynamically adds relevant checklist items based on patient complaint classification
2. **Clinical Summary Synthesis** — Generates structured shift handoff summaries from session data, vitals, and nurse observations
3. **Shift Handoff Generation** — Produces provider-ready handoff briefs with nursing recommendations

Each surface has:
- **Deterministic fallback** — Template-based fallback checklists and summaries when AI is unavailable or disabled
- **Kill switches** — Per-feature toggle (`LLM_ENABLE_CHECKLIST_AUGMENTATION`, `LLM_ENABLE_SUMMARY_SYNTHESIS`)
- **Rate limiting** — Separate PHI rate limit and LLM rate limit tiers
- **Prompt registry** — Versioned prompt templates with structured output schemas

---

## Security & Compliance

- **PHI encryption at rest** — AES-256-GCM envelope encryption for all protected health information
- **Encryption key rotation** — Dual-key rotation window with zero-downtime re-encryption
- **JWT auth** — Short-lived access tokens (30 min) + refresh token rotation + token denylist
- **Role-based access control** — Four-tier RBAC (Nurse, Charge Nurse, Facility Admin, Super Admin)
- **Audit logging** — Event-driven audit trail via internal event bus
- **Rate limiting** — Tiered rate limits (global, PHI-specific, LLM-specific)
- **CSP + CORS** — Configurable content security policy and origin allowlisting
- **Secrets management** — All production secrets in AWS Secrets Manager with KMS encryption; never in code or env files

---

## Getting Started

### Prerequisites

- Node.js 22+
- pnpm 10+
- Docker (for PostgreSQL and Redis)

### Setup

```bash
# Clone the repo
git clone https://github.com/jilanihammad/careprep.git
cd careprep

# Install dependencies
pnpm install

# Copy environment template
cp .env.example .env
# Fill in values (OpenAI API key required for AI features; mock adapters available for dev)

# Start local databases
docker compose up -d

# Run database migrations
pnpm db:generate

# Start development servers
pnpm dev
```

- **API** runs on `http://localhost:3002`
- **Web** runs on `http://localhost:3000`

---

## Project Stats

- **~38,000 lines** of TypeScript across API, web, shared packages, and infrastructure
- **11 Prisma models** with multi-tenant scoping and full-text search
- **9 API modules** — Auth, Patient, Session, Checklist, Summary, Readiness, Question Bank, Analytics, Billing, EHR Integration, LLM
- **Feature-sliced frontend** — Auth, Patient Roster, Checklist, Summary, Admin, Readiness
- **AI launch evals** — Automated smoke tests against live OpenAI API for prompt quality validation

---

## Tech Stack

**Backend:** TypeScript · Fastify 5 · Prisma 6 · PostgreSQL 16 · Redis 7 · OpenAI API

**Frontend:** Next.js 15 · React 19 · TanStack Query · Radix UI · Tailwind CSS · React Hook Form + Zod

**Infrastructure:** AWS CDK v2 · RDS · ElastiCache · Secrets Manager · KMS · Docker

**Tooling:** Turborepo · pnpm · Vitest · ESLint · Prettier · Husky

---

## License

Proprietary. All rights reserved.

---

<div align="center">
Built by <a href="https://github.com/jilanihammad">Hammad Jilani</a>
</div>
