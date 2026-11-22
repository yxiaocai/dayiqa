/**
 * 运行时展示与模式开关的单一入口。
 * 版本取自 package.json，避免页脚再手写一份。
 * USE_MOCK 与 api client 共用此常量，避免两处判断不一致。
 */
import pkg from "../../package.json";

export const APP_VERSION: string = pkg.version;
export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== "false";
