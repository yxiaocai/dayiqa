/**
 * 真实 / Mock 模式入口与会话防线。
 * 默认拉起两个子进程分别跑逻辑断言；若提供真实模式构建目录或已启动的登录 URL，
 * 再检查「页面上没有可点击的演示入口」（不只搜源码字符串）。
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const require = createRequire(import.meta.url);
const pkg = require("../package.json") as { version: string };

let passed = 0;
let failed = 0;
function check(title: string, ok: boolean, detail?: string) {
  if (ok) {
    passed += 1;
    console.log(`PASS  ${title}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${title}${detail ? "  :: " + detail : ""}`);
  }
}

function installStorage() {
  const make = () => {
    const m = new Map<string, string>();
    return {
      getItem(k: string) {
        return m.has(k) ? m.get(k)! : null;
      },
      setItem(k: string, v: string) {
        m.set(k, String(v));
      },
      removeItem(k: string) {
        m.delete(k);
      },
      clear() {
        m.clear();
      },
      key(i: number) {
        return [...m.keys()][i] ?? null;
      },
      get length() {
        return m.size;
      },
    };
  };
  const sessionStorage = make();
  const localStorage = make();
  const window = {
    sessionStorage,
    localStorage,
    dispatchEvent() {
      return true;
    },
    addEventListener() {},
    removeEventListener() {},
  };
  Object.assign(globalThis, { sessionStorage, localStorage, window });
}

async function runWorker() {
  const mode = process.env.NEXT_PUBLIC_USE_MOCK === "false" ? "real" : "mock";
  console.log(`\n— auth-mode worker: ${mode} —`);
  if (mode === "real") {
    process.env.NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:9/api/v1";
  }
  installStorage();
  const { USE_MOCK, APP_VERSION } = await import("@/lib/runtime-config");
  const { loginAs, listDemoAccounts, restoreSession } = await import("@/lib/api/auth");
  const { ApiRequestError } = await import("@/lib/api/client");
  const { clearMemorySession, getCurrentUser, setSession } = await import("@/lib/session");

  check(`${mode}: APP_VERSION 与 package.json 一致`, APP_VERSION === pkg.version, `${APP_VERSION} vs ${pkg.version}`);
  check(`${mode}: USE_MOCK 与环境一致`, mode === "mock" ? USE_MOCK === true : USE_MOCK === false, String(USE_MOCK));

  if (mode === "mock") {
    const accounts = listDemoAccounts();
    check("mock: listDemoAccounts 非空且含 id", accounts.length > 0 && accounts.every((a) => !!a.id));
    clearMemorySession();
    const res = await loginAs("u-zhang");
    const after = getCurrentUser();
    check(
      "mock: loginAs 可演示登录并写入会话",
      res.data.user.id === "u-zhang" && after?.id === "u-zhang" && after?.displayName !== undefined,
      after?.id,
    );
    const switched = await loginAs("u-li");
    check(
      "mock: loginAs 可切换到另一演示账号",
      switched.data.user.id === "u-li" && getCurrentUser()?.id === "u-li",
      getCurrentUser()?.id,
    );
    const back = await loginAs("u-zhang");
    void back;
    clearMemorySession();
    // 留下 mock refresh，restore 应能恢复
    const again = await restoreSession();
    check(
      "mock: 留下 mock refresh 后 restoreSession 可恢复",
      again === "ok" && getCurrentUser()?.id === "u-zhang",
      `${again} ${getCurrentUser()?.id ?? "none"}`,
    );
  } else {
    check("real: listDemoAccounts 为空（无可点演示入口数据）", listDemoAccounts().length === 0, String(listDemoAccounts().length));
    const sentinel = {
      id: "u-sentinel-real",
      email: "sentinel@local.test",
      displayName: "哨兵用户",
      avatarUrl: null,
      role: "student" as const,
      mustChangePassword: false,
      bio: null,
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    setSession({ accessToken: "sentinel-access", user: sentinel });
    let threw: { status?: number; code?: string } | null = null;
    try {
      await loginAs("u-zhang");
    } catch (err) {
      threw =
        err instanceof ApiRequestError
          ? { status: err.status, code: err.code }
          : { code: err instanceof Error ? err.message : String(err) };
    }
    const after = getCurrentUser();
    check(
      "real: loginAs 拒绝（403 FORBIDDEN）",
      !!threw && threw.status === 403 && threw.code === "FORBIDDEN",
      JSON.stringify(threw),
    );
    check(
      "real: loginAs 失败后不改当前会话",
      after?.id === sentinel.id && after?.displayName === sentinel.displayName,
      after?.id,
    );

    // 残留 mock session 不得恢复
    setSession({ accessToken: "sentinel-access", user: sentinel });
    window.sessionStorage.setItem("qa-site.mock-refresh", "mock-refresh-leftover");
    window.localStorage.setItem("qa-site.mock-refresh", "mock-refresh-leftover-ls");
    window.sessionStorage.setItem("qa-site.mock-revoked-refresh", "[]");
    window.localStorage.setItem("qa-site.session", JSON.stringify({ accessToken: "leak", user: sentinel }));
    clearMemorySession();
    const restored = await restoreSession();
    const user = getCurrentUser();
    check(
      "real: 残留 mock sessionStorage/localStorage 不能恢复为已登录",
      restored === "none" && user == null,
      `${restored} ${user?.id ?? "null"}`,
    );
    check(
      "real: 恢复后已清除 mock 会话键（草稿键不在清除之列）",
      window.sessionStorage.getItem("qa-site.mock-refresh") == null &&
        window.localStorage.getItem("qa-site.mock-refresh") == null,
    );
  }

  console.log(`${mode} worker done, failed=${failed}`);
  if (failed > 0) process.exit(1);
}

const DEMO_TEXT_MARKERS = [
  "当前为 mock 环境",
  "演示密码",
  "student123",
  "teacher123",
  "admin1234",
  "zhao@example.com",
  "Temp1234",
];
const DEMO_ACCOUNT_EMAILS = [
  "li@example.com",
  "zhang@example.com",
  "chen@example.com",
  "wang@example.com",
  "liu@example.com",
  "zhao@example.com",
];

function walkFiles(dir: string, acc: string[] = []): string[] {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walkFiles(p, acc);
    else acc.push(p);
  }
  return acc;
}

function inspectRealBuild(buildDir: string) {
  console.log(`\n— inspect real build: ${buildDir} —`);
  const loginHtml = path.join(buildDir, "server/app/login.html");
  const hasLogin = existsSync(loginHtml);
  check("真实构建存在 login.html", hasLogin, loginHtml);
  if (!hasLogin) return;
  const html = readFileSync(loginHtml, "utf8");
  check(
    "真实构建 login.html 页脚含 package 版本且无 Mock 提示",
    html.includes(`师生答疑网站前端 v${pkg.version}`) && !html.includes("当前使用 Mock 数据"),
  );
  const hit = DEMO_TEXT_MARKERS.filter((m) => html.includes(m));
  check("真实构建 login.html 不含演示文案", hit.length === 0, hit.join(","));

  // LoginPage 专属 chunk：不应再渲染演示按钮
  const candidates = walkFiles(path.join(buildDir, "static/chunks")).concat(
    walkFiles(path.join(buildDir, "server/chunks")),
  );
  const loginChunks = candidates.filter((f) => /LoginPage/i.test(f) && !f.endsWith(".map"));
  check("真实构建含 LoginPage 产物（便于检查可点击入口）", loginChunks.length > 0, String(loginChunks.length));
  for (const f of loginChunks) {
    const t = readFileSync(f, "utf8");
    const rel = path.relative(buildDir, f);
    // 文案字符串可能留在死分支里；可点击入口须被模式开关短路，演示列表不能无条件求值
    const hasGrid = /className:"mt-6 grid gap-3 sm:grid-cols-2"/.test(t);
    const gridGuarded = /\w+\.f&&[^;]*grid gap-3/.test(t);
    const listGuarded = /\w+\.f\?\(0,\w+\.L\)\(\):\[\]/.test(t);
    check(`LoginPage 演示网格被模式开关短路 (${rel})`, !hasGrid || gridGuarded);
    check(`LoginPage 演示账号列表仅在开关为真时求值 (${rel})`, listGuarded);
  }
  const allJs = candidates.filter((f) => f.endsWith(".js"));
  const inlinedFalse = allJs.some((f) => {
    const t = readFileSync(f, "utf8");
    return /\["f",0,!1\]/.test(t) || /USE_MOCK\s*=\s*!1/.test(t);
  });
  check("真实构建将 USE_MOCK 内联为 false（!1）", inlinedFalse);
}

async function inspectRealLoginUrl(url: string) {
  console.log(`\n— inspect real login URL: ${url} —`);
  const res = await fetch(url, { redirect: "follow" });
  const html = await res.text();
  check(`GET ${url} HTTP 200`, res.status === 200, String(res.status));
  check(
    "真实登录页页脚含 package 版本且无 Mock 提示",
    html.includes(`师生答疑网站前端 v${pkg.version}`) && !html.includes("当前使用 Mock 数据"),
  );
  const textHits = DEMO_TEXT_MARKERS.filter((m) => html.includes(m));
  check("真实登录页 HTML/RSC 不含演示文案", textHits.length === 0, textHits.join(","));
  const emailHits = DEMO_ACCOUNT_EMAILS.filter((m) => html.includes(m));
  check("真实登录页不列出演示账号邮箱（无可点入口）", emailHits.length === 0, emailHits.join(","));
  // 已加载脚本：演示网格必须被编译期 false 开关短路，不能只看字符串是否还在死分支里
  const scripts = [...html.matchAll(/src="(\/_next\/static\/[^"]+)"/g)].map((m) => m[1]);
  const origin = new URL(url).origin;
  let sawLoginPage = false;
  let gridUnguarded = false;
  let mockFlagTrue = false;
  for (const src of scripts) {
    try {
      const js = await (await fetch(origin + src)).text();
      if (/className:"mt-6 grid gap-3 sm:grid-cols-2"/.test(js) || /LoginPage/.test(js) || js.includes("演示密码")) {
        sawLoginPage = true;
        if (/className:"mt-6 grid gap-3 sm:grid-cols-2"/.test(js) && !/\w+\.f&&[^;]*grid gap-3/.test(js)) {
          gridUnguarded = true;
        }
      }
      if (/\["f",0,!0\]/.test(js) && js.includes("师生答疑网站前端")) mockFlagTrue = true;
      if (/\["f",0,!1\]/.test(js)) mockFlagTrue = false;
    } catch {
      // 单个脚本失败不作为通过
    }
  }
  check("真实登录页脚本中演示网格被模式开关短路", !gridUnguarded);
  check("真实登录页脚本将 USE_MOCK 编为 false", sawLoginPage && !mockFlagTrue);
}

async function runParent() {
  const hook = pathToFileURL(path.join(here, "markdown-check-register.mjs")).href;
  const self = path.join(here, "check-auth-mode.ts");
  const runOne = (mock: string) =>
    new Promise<number>((resolve) => {
      const child = spawn(
        process.execPath,
        ["--import", hook, self],
        {
          cwd: root,
          stdio: "inherit",
          env: {
            ...process.env,
            AUTH_MODE_WORKER: "1",
            NEXT_PUBLIC_USE_MOCK: mock,
            NEXT_PUBLIC_API_BASE_URL:
              mock === "false" ? "http://127.0.0.1:9/api/v1" : process.env.NEXT_PUBLIC_API_BASE_URL,
          },
        },
      );
      child.on("exit", (code) => resolve(code ?? 1));
    });

  const mockCode = await runOne("true");
  const realCode = await runOne("false");
  check("mock 模式逻辑子进程退出码 0", mockCode === 0, String(mockCode));
  check("真实模式逻辑子进程退出码 0", realCode === 0, String(realCode));

  const buildDir = process.env.AUTH_MODE_REAL_BUILD;
  const loginUrl = process.env.AUTH_MODE_REAL_URL;
  if (buildDir) inspectRealBuild(buildDir);
  else console.log("（未设置 AUTH_MODE_REAL_BUILD，跳过真实构建产物检查）");
  if (loginUrl) await inspectRealLoginUrl(loginUrl);
  else console.log("（未设置 AUTH_MODE_REAL_URL，跳过真实登录页 HTTP 检查）");

  console.log(`\n${passed} 通过, ${failed} 失败`);
  if (failed > 0) process.exit(1);
}

if (process.env.AUTH_MODE_WORKER === "1") {
  runWorker().catch((err) => {
    console.error(err);
    process.exit(2);
  });
} else {
  runParent().catch((err) => {
    console.error(err);
    process.exit(2);
  });
}
