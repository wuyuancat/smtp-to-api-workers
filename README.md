# smtp-to-api-workers

一个基于 Cloudflare Workers 的 SMTP-to-API 转换脚本。

## 功能

- 通过环境变量配置 SMTP 风格参数（如 `SMTP_HOST`、`SMTP_PORT`、`SMTP_USERNAME`、`SMTP_FROM`）
- 接收统一 JSON 邮件请求
- 按需转成以下 API 格式并发送：
  - Resend API
  - Mailgun API

## 环境变量

### 通用 SMTP 风格配置

- `SMTP_PROVIDER`：默认发送渠道，`resend` 或 `mailgun`（默认 `resend`）
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_SECURE`
- `SMTP_USERNAME`
- `SMTP_PASSWORD`
- `SMTP_FROM`：默认发件人
- `SMTP_TO`：默认收件人（逗号分隔）
- `SMTP_REPLY_TO`：默认回复地址

### Resend

- `RESEND_API_KEY`

### Mailgun

- `MAILGUN_API_KEY`
- `MAILGUN_DOMAIN`

## API

### 1) 查看当前 SMTP 配置

`GET /smtp-config`

> 返回非敏感配置（不会返回密码或 API Key）。

### 2) 发送邮件

`POST /send`

请求体（JSON）：

```json
{
  "provider": "resend",
  "from": "noreply@example.com",
  "to": ["user@example.com"],
  "subject": "Hello",
  "text": "Plain text body",
  "html": "<p>HTML body</p>",
  "cc": ["cc@example.com"],
  "bcc": ["bcc@example.com"],
  "replyTo": "reply@example.com"
}
```

- `provider` 可选：`resend` 或 `mailgun`；不传则使用 `SMTP_PROVIDER`
- `from`、`to`、`text/html` 可从请求体传入，也可部分使用环境变量默认值（如 `SMTP_FROM`、`SMTP_TO`）

## 本地开发

```bash
wrangler dev
```

## 部署

```bash
wrangler deploy
```
