"use client";

import MDEditor, { commands } from "@uiw/react-md-editor";
import type { ComponentProps } from "react";

/**
 * 去掉编辑器默认工具栏的「图片」命令：它会插入 `![](url)`（外链图片形式），规则 v1.0.7 第 14 条只允许
 * `![…](attachment://…)`，这种写法只由我们的上传流程（MarkdownEditor.insertImage）生成。
 */
const toolbarCommands = commands.getCommands().filter((c) => c.name !== "image");

export default function MdEditorNoImage(props: ComponentProps<typeof MDEditor>) {
  return <MDEditor commands={toolbarCommands} {...props} />;
}
