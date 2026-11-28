#!/usr/bin/env bash
# 本机 PostgreSQL 启停脚本（无 docker / 无 root 时使用 npm 包 embedded-postgres 自带的真实 PostgreSQL 二进制）。
# 用法：scripts/local-pg.sh start|stop|status
# 数据目录：.pgdata（已在 .gitignore）；监听 127.0.0.1:${PGPORT:-5432}；
# 创建角色 qa/qa 以及数据库 qa_site、qa_site_test。仅限本地开发，勿用于生产。
set -euo pipefail
cd "$(dirname "$0")/.."
os=$(uname -s | tr '[:upper:]' '[:lower:]')
arch=$(uname -m)
case "$arch" in
  x86_64) arch=x64 ;;
  aarch64|arm64) arch=arm64 ;;
esac
case "$os" in
  linux|darwin) ;;
  *) echo "不支持的系统：$os $arch" >&2; exit 1 ;;
esac
BIN="$(pwd)/node_modules/@embedded-postgres/${os}-${arch}/native/bin"
if [ ! -x "$BIN/initdb" ]; then
  echo "找不到 $BIN/initdb。请先 npm install，并允许 @embedded-postgres/${os}-${arch} 的安装脚本。" >&2
  exit 1
fi
DATA="$(pwd)/.pgdata"
PORT="${PGPORT:-5432}"
# Linux 常见 C.UTF-8；macOS 往往没有这个名字，退回 C（编码仍是 UTF8）
LOCALE=C.UTF-8
if ! locale -a 2>/dev/null | grep -qi '^c\.utf-\?8$'; then
  LOCALE=C
fi

case "${1:-}" in
  start)
    # 多个进程（例如同时跑 npm test）可能同时调用 start：用文件锁串行化，避免重复 initdb / 重复建库
    if command -v flock >/dev/null 2>&1; then
      exec 9>"/tmp/qa-local-pg.$(id -u).lock"
      flock 9
    fi
    if [ ! -d "$DATA" ]; then
      echo "初始化数据目录 $DATA"
      pwfile=$(mktemp); echo "qa" > "$pwfile"
      "$BIN/initdb" -D "$DATA" -U qa --pwfile="$pwfile" --auth=scram-sha-256 -E UTF8 --locale="$LOCALE" >/dev/null
      rm -f "$pwfile"
    fi
    if "$BIN/pg_ctl" -D "$DATA" status >/dev/null 2>&1; then
      echo "PostgreSQL 已在运行"
    else
      # 不让常驻 postgres 继承启动锁，否则首次冷启动后其它测试进程永久等锁。
      "$BIN/pg_ctl" -D "$DATA" -o "-p $PORT -k /tmp -c listen_addresses=127.0.0.1" -l "$DATA/server.log" -w start 9>&- >/dev/null
      echo "PostgreSQL 已启动，端口 $PORT"
    fi
    export PGPASSWORD=qa
    # 部分平台的嵌入式包只带服务器二进制，没有 psql；这时用项目依赖里的 node-pg 建库。
    if [ -x "$BIN/psql" ]; then
      psqlq() { "$BIN/psql" -h 127.0.0.1 -p "$PORT" -U qa -d postgres -v ON_ERROR_STOP=1 -qAt "$@"; }
      for db in qa_site qa_site_test; do
        if [ "$(psqlq -c "SELECT 1 FROM pg_database WHERE datname='$db'")" != "1" ]; then
          psqlq -c "CREATE DATABASE $db"
          echo "已创建数据库 $db"
        fi
      done
    else
      PGPORT="$PORT" node -e '
        const { Client } = require("pg");
        const names = ["qa_site", "qa_site_test"];
        (async () => {
          const c = new Client({
            host: "127.0.0.1", port: Number(process.env.PGPORT),
            user: "qa", password: "qa", database: "postgres",
          });
          await c.connect();
          for (const name of names) {
            const r = await c.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
            if (r.rowCount === 0) {
              await c.query("CREATE DATABASE " + name);
              console.log("已创建数据库 " + name);
            }
          }
          await c.end();
        })().catch((e) => { console.error(e); process.exit(1); });
      '
    fi
    ;;
  stop)
    "$BIN/pg_ctl" -D "$DATA" -m fast stop || true
    ;;
  status)
    "$BIN/pg_ctl" -D "$DATA" status
    ;;
  *)
    echo "用法：$0 start|stop|status"; exit 1;;
esac
