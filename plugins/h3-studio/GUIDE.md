# MiniMax-H3 Studio

在「设置 → 渠道」接入自建的 [MiniMax-H3 Studio](https://github.com/MarsSovereign/minimax-h3-studio)，用本地 GPU 生成视频、图片和配音，不经过云端服务。

## Studio 端

在 Studio 的 `.env` 中设置后重新部署（`./deploy.sh server`）：

```bash
# 纯 Web 版需要：允许画布页面跨域访问，按画布的访问地址填写，多个用逗号分隔
H3_CORS_ORIGINS=http://localhost:5173
# 可选：访问令牌
H3_API_TOKEN=
```

本地版（CLI / 桌面版）由本地服务发请求，不需要设置跨域。

## 画布端

1. 启用本插件。
2. 「设置 → 渠道」新建渠道：服务地址填 Studio 地址（如 `http://gpu-host:8190`），API Key 填 `H3_API_TOKEN`；Studio 没设令牌时随便填一段文字。
3. 手动添加模型，选择用途，「调用方式」在「插件」分类里选对应的 Studio 脚本：

| 用途 | 调用方式 | 模型名 |
| --- | --- | --- |
| 视频 | MiniMax-H3 Studio 视频 | `h3`（Studio 推荐）或 Studio 的模型选择，如 `fasth3-omniref`、`larryvrh-v4-sparse` |
| 图片 | MiniMax-H3 Studio 图片 | `qwen-image-21-turbo`、`flux-klein-4b`、`moss` |
| 音频 | MiniMax-H3 Studio 配音 | `qwen3_tts`、`voxcpm2`、`omnivoice` |

## 参数对应

- 视频「首尾帧」：无图为文生视频，第 1 张为首帧，第 2 张为尾帧。「全能参考」：参考图最多 6 张，参考视频最多 3 段（每段至少 2 秒）。第一段音频作为引导音频。
- 时长 2–15 秒；480p 及以下对应 Studio 544p，其余对应 768p；比例就近取 16:9、9:16、4:3、3:4、1:1，带首帧时跟随图片。
- 图片多张时每张是一个独立任务。配音填写「朗读风格要求」时按要求设计音色，否则用模型默认音色，结果为 WAV。

## 注意

- Studio 只有一张 GPU，所有任务按顺序排队。图片和配音单条最多等待 1 小时，超时后画布报错，但任务仍在 Studio 里运行。
- Studio 删除任务后，尚未保存到画布的结果地址会失效；画布生成成功时会把结果存到本地。
