# 716 / 规则15.10 独立增量交付

仅测试与文档5文件变更；70个src文件与依赖/配置/迁移/脚本对711字节相同。完整diff/hash见delivery/。

## 在全新工作目录复现（本次未额外重复运行）
前提：Node >=20.19，Linux/PostgreSQL环境符合backend README，npm ci可联网。测试默认独立库。

BATCH='/workspace/dayi-qa/backend/releases/dayi-qa-716-rule15-10-20261119T035944-PST-3bc260d0'
(cd "$BATCH" && sha256sum -c SHA256SUMS)
DEST=$(mktemp -d)
tar --keep-old-files -xzf "$BATCH/dayi-qa-backend-716-rule15-10.tar.gz" -C "$DEST"
# 仅解出工作副本需要写权限；不改任何冻结批次。
chmod -R u+w "$DEST/parent"
cd "$DEST/parent/backend"
npm ci
export MARKDOWN_CASES_FILE="$DEST/parent/shared/markdown-image-cases.json"
npm test -- --runTestsByPath test/qa-questions-core.e2e-spec.ts
npm test
npm run build
npx tsc --noEmit -p tsconfig.json

归档parent/backend/../shared恰好是parent/shared；默认测试读取路径吻合。mktemp新目录与--keep-old-files避免覆盖。

本增量实际仅定向66/全量716(13套件、失败0、skip0、共享127例+结构断言)/build/tsc各1次。日志evidence/rule15-10/；原日志 /workspace/dayi-qa/backend/logs/verification-2026-11-19-rule15-10。711双包历史验收、694快照、672旧三连/并发不代表本版；本版无三连/并发，待PM另安排增量验收。

fixture当前运行前后hash一致；无法证明与历史711运行时文件字节相同，不补造历史证据。

新批次文件0444、目录0555，owner可chmod，非不可变存储；旧双包文件与权限未改。
