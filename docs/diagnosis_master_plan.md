# Diagnosis Master Plan for Pigout Application

## Project Overview
- Target Application: **Pigout** (React-based, Korean Localization)
- Local Repository Path: `C:\kenny_work\260224_pigout_ko`
- Deployed URL: [https://pigout.vercel.app/](https://pigout.vercel.app/)

## Key Objectives
1. Validate consistency between local source code and production deployment.
2. Focus on edge-case analysis, including:
   - Network instability.
   - Invalid user inputs.
   - Error-handling exceptions.
3. Utilize **GitHub Copilot models as primary engines** (GPT-4o, Claude 3.5 Sonnet).
4. Switch to **Gemini Pro** for large-scale benchmarks as necessary.

## Task Partitioning
### A. PM (pm-lead)
**Goal:** Analyze the project structure and define agent-level responsibilities.
- Explore `package.json` and `src/App.js` for:
  1. Dependencies and tech stack definitions.
  2. Core application structure and entry points.

**Deliverable:** This document.

### A-1. Designer (ux-designer)
**Goal:** Perform a functional audit of the user interface.
- Review user flows:
  1. **Main → Search → Results → Detail → Write Review.**
- Validate visual consistency (fonts, colors, alignments, mobile responsiveness).
- Analyze UX for error states (e.g., "No results" pages).
- Document findings in `designs/ux_audit_report.md`.

### B. Developer (senior-coder)
**Goal:** Perform in-depth source code analysis.
- Focus areas:
  - React Hooks.
  - State management logic.
  - API call design & error-handling.
  - Korean localization logic.
- Create `src/code_analysis_report.md`.

### C. Reviewer (qa-reviewer)
**Goal:** Verify the deliverables and identify gaps.
- Ensure security robustness:
  - Input validation (e.g., XSS protections).
  - Performance (unnecessary renders).
- Compare implemented design logic against project intent.
- Write detailed findings in `reports/security_and_qa_log.md`.

### D. Documentation (doc-specialist)
**Goal:** Summarize team output into a cohesive report.
- Create final deliverable as `README.md`.
  - Sections:
    - Top 3 critical issues.
    - Technical problem summary list.
    - UX/UI improvement recommendations.