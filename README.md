# BLOCKTRO

**Retro CRT Roguelite Block-Puzzle for iOS** — Inspired by *Block Blast* 8×8 drag-and-drop gameplay fused with *Balatro*'s tactile CRT retro aesthetic, varied stage objectives, escalating combos, and relic buffs.

## Tech Stack
- **Language**: TypeScript (`strict: true`)
- **Renderer**: PixiJS v8 (WebGL 2D + GLSL CRT shaders, 60fps pooled FX)
- **Audio**: 100% Procedural Web Audio API Retro Synth (SFX + theme-reactive BGM)
- **Build & Test**: Vite + Vitest
- **iOS Native Packaging**: Capacitor (Taptic Haptics, offline storage, Safe Area, App Store / TestFlight)

## Documentation & Vibe-Coding System
- [AGENTS.md](AGENTS.md) — Strict engineering & AI session rules (anti-bloat, 60fps guardrails)
- [PROJECT_STATE.md](PROJECT_STATE.md) — Current live project status & next session pointer
- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) — Full Game Design Document (6 objectives, 5 CRT themes, 6 buffs, layout)
- [docs/ARCHITECTURE_MAP.md](docs/ARCHITECTURE_MAP.md) — Layered architecture, anti-lag rules & Symptom-to-File Debug Map
- [docs/WORKFLOW_AND_SESSIONS.md](docs/WORKFLOW_AND_SESSIONS.md) — GitHub Flow, CI & Multi-Chat Handoff Prompts
- [docs/ROADMAP.md](docs/ROADMAP.md) — Milestone breakdown (1 chat = 1 small PR)
