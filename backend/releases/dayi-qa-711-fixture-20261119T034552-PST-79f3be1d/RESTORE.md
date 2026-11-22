# 711 fixture 补充批次（仅本地打包）

原文件：/workspace/dayi-qa/shared/markdown-image-cases.json
原文件/快照 SHA256：86bf9b24430458329b6db921bbe6bf1978da5bd163032b9200b573c5438b28d8
实际 JSON 数组127案例（唯一id，markdown字符串，expectReject布尔，note可选字符串）。
补充归档 SHA256：93f70ecab1f292e04d50f9e219a3ced5acf5f38ea3ec5d3e9a72408a7012d361
主包仍为：6e6aa049d09f0bf87cf5a5a6f7c0419cc39e0e480cdb1309426f33d5bc3013b2

恢复命令（将PROJECT改为新项目绝对路径；项目须已有backend/）：

    SUP='/workspace/dayi-qa/backend/releases/dayi-qa-711-fixture-20261119T034552-PST-79f3be1d'
    PROJECT='/absolute/path/to/project'
    (cd "$SUP" && sha256sum -c SHA256SUMS)
    python3 "$SUP/restore_fixture.py" --parent "$PROJECT"

恢复脚本只创建 $PROJECT/shared/markdown-image-cases.json；不覆盖已有文件，已有同名文件（即使相同）也停止，不跟随symlink。不要解到backend/内部。与backend/test/markdown-shared-cases.e2e-spec.ts第10行默认读取路径吻合。

在主包已解到 $PROJECT/backend/，并满足README的Node/PostgreSQL环境后，可复现原验证命令（本次未执行）：

    cd "$PROJECT/backend"
    npm ci
    export MARKDOWN_CASES_FILE="$PROJECT/shared/markdown-image-cases.json"
    npm test -- --runTestsByPath test/qa-state.e2e-spec.ts
    npm test
    npm run build
    npx tsc --noEmit -p tsconfig.json

若需新建主项目，从不存在的路径开始以避免覆盖：

    MAIN='/workspace/dayi-qa/backend/releases/dayi-qa-711-20261119T034427-PST-496a09b3/dayi-qa-backend-711.tar.gz'
    PROJECT='/absolute/path/to/new-project'
    mkdir -- "$PROJECT" && tar --keep-old-files -xzf "$MAIN" -C "$PROJECT"

然后按上面恢复fixture及npm命令操作。依赖安装需要网络；测试默认用本地PostgreSQL独立库，环境要求详见主包README。以上命令仅供接收方运行，本次未运行测试或构建。

历史同一性不可证：711日志仅证明当时shared-cases套件通过，未记录该fixture内容hash；主包校验清单明确未包含它。本次127案例快照与711测试时文件是否字节相同无法证明，不以mtime/案例数代替证据。
711原验证仍仅定向51/全量711/build/tsc各一次；694前版及672旧三连/并发不代表711。

所有新产物0444，批次目录0555；owner可chmod，并非不可变存储。旧冻结批次内容及权限未改。
