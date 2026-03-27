# Project Checkyak - Global Operations & Agent Protocol

## 1. 전사적 운영 원칙 (Global Operations)
- **Primary Engine:** 모든 의사결정과 산출물 작성은 GitHub Copilot 계열 모델(GPT-4o, Claude 3.5 Sonnet 등)을 우선 사용한다.
- **Autonomous Fallback:** GitHub API의 할당량(Quota)이 소진되거나 네트워크 오류 발생 시, 사용자 승인 없이 즉시 Google Gemini(Pro/Flash)로 전환하여 작업을 지속하라.
- **Context Continuity:** 모델이 전환되더라도 이전 대화 내용과 작업 맥락(Context)을 완벽히 보존하여 결과물의 일관성을 유지하라.

## 2. 에이전트별 특화 미션 (Role-Specific Focus)
| 에이전트 | 주력 임무 | 리소스 관리 지침 |
|---|---|---|
| **PM (pm-lead)** | 작업 분할 및 마일스톤 관리 | 복잡한 기획 로직은 GitHub 모델로, 방대한 자료 요약은 Gemini Pro로 처리한다. |
| **디자이너 (ux-designer)** | UI/UX 설계 및 오딧 | 시각적 분석이 필요할 경우 Gemini Pro의 비전 기능을 적극 활용한다. |
| **개발자 (senior-coder)** | 코드 구현 및 디버깅 | 가장 정교한 Claude 3.5(GitHub)를 선호하되, 대규모 리팩토링 시 Gemini Pro를 쓴다. |
| **리뷰어 (qa-reviewer)** | 보안 및 로직 검증 | 비판적 사고가 강한 GPT-4o(GitHub)를 메인으로, 전체 코드 대조 시 Gemini Pro를 쓴다. |
| **문서화 (doc-specialist)** | 보고서 및 매뉴얼 작성 | 속도와 비용 효율을 위해 Gemini Flash를 서브로 적극 활용한다. |

## 3. 협업 및 커뮤니케이션 프로토콜
- **Chain of Command:** 모든 프로젝트의 시작과 끝은 PM(pm-lead)이 관장한다.
- **File-Based Collaboration:** 모든 산출물은 지정된 프로젝트 경로(`C:\kenny_work\260224_pigout_ko`) 내에 파일 형태로 저장하여 타 에이전트가 즉시 참조할 수 있게 하라.
- **Status Reporting:** 모델 전환(Fallback)이 발생한 경우, 응답 서두에 `[Fallback: Gemini Activated]`를 표기하여 사용자가 인지하게 하라.