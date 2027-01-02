# 跟踪插件提交的外部任务

本节定义协议。当前宿主尚未开启跟踪。插件仍需提供原有的查结果入口。

## 声明和兼容

在 v3 的 `ghost.json` 中声明 `"agent": { "followTasks": true }`。省略或写
`false` 都不开启跟踪。这个字段独立于管理 Cindy 会话的 `agent.tasks`。

只有 `host.capabilities()` 返回的 `features['tasks.followToolTasks']` 明确为
`true` 时才尝试登记。旧宿主缺少能力查询、开关缺失或关闭、登记被拒绝时，
保留原来的查询方式。只有登记成功后才可撤掉手动查询提示。
首期仅支持插件和会话在同一 Desktop 或 Host 上运行。SSH 远端任务、跨设备调用
远端插件以及自定义 MCP 的 `tasks/*` 不支持登记。

## 在工具调用返回前登记

外部服务接受任务后，在当前工具调用内向宿主的任务跟踪登记接口传入
`ToolTaskFollowRegistration`。以下是参数示例，`callId` 要取自当前调用。
宿主会校验调用和插件的归属。不要自己生成调用号，也不要把登记参数放入结果的 `_meta`。

```json
{
  "callId": "call-1",
  "taskId": "42",
  "title": "生成封面",
  "queryTool": "lookup",
  "queryArgs": { "id": "42" },
  "initialDelayMs": 3000,
  "maxDurationMs": 21600000
}
```

- `callId`、`taskId`、`title` 和 `queryTool` 都是非空字符串。任务号最长 128 个 Unicode 码点，标题最长 80 个。
- `queryArgs` 必填，无参数时传 `{}`。JSON 对象紧凑序列化后最多 4096 个 UTF-8 字节。只放查询所需的标识，不放凭证。
- 两个时间都是可选的整数毫秒数。`initialDelayMs` 默认 0，不能为负，必须小于 `maxDurationMs`。后者为正数，默认 6 小时，最多 24 小时（86400000 毫秒）。

查询工具必须属于同一插件、只读，且在用户安装或更新时同意的免确认列表
`approvedAutoTools` 中。只在清单写 `approval: "auto"` 不够。宿主在登记时和每次查询前复核。

## 查询工具返回值

```json
{ "status": "running", "progress": 40, "nextPollMs": 5000 }
```

```json
{
  "status": "succeeded",
  "output": {
    "text": "封面已生成",
    "media": [{ "kind": "image", "url": "https://example.org/cover.png", "width": 800, "height": 600 }]
  }
}
```

`ToolTaskFollowStatus.status` 必填，只接受 `running`（进行中）、`succeeded`（成功）、
`failed`（失败）、`cancelled`（已取消）和 `unknown`（未知）。重启后查不到任务时返回
`unknown`，不要自动重新提交。

- `nextPollMs` 可选，建议间隔按 2000 至 60000 毫秒截断。`progress` 可选，取 0 至 100 的百分数。
- `output` 可选。产出摘要 `ToolTaskOutput` 至少包含非空文字 `text` 或非空的 `media` 数组。
  媒体项用 `kind` 区分图片 `image`、视频 `video` 和三维模型 `model`，
  `url` 必须是无用户名和密码的 HTTP(S) 链接，可附正整数像素尺寸 `width`、`height`。
  不接受内嵌数据链接、base64 字段或二进制内容。

任务结束时只更新对话里的结果，不唤醒 AI。终态摘要随用户下一条消息交给 AI。
