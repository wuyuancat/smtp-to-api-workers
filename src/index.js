const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

function normalizeList(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function base64Encode(value) {
  if (typeof btoa === 'function') return btoa(value);
  return Buffer.from(value).toString('base64');
}

function buildMessage(payload, env) {
  const message = {
    from: payload.from || env.SMTP_FROM,
    to: normalizeList(payload.to || env.SMTP_TO),
    cc: normalizeList(payload.cc),
    bcc: normalizeList(payload.bcc),
    subject: payload.subject || '',
    text: payload.text || '',
    html: payload.html || '',
    replyTo: payload.replyTo || env.SMTP_REPLY_TO || '',
  };

  if (!message.from) {
    throw new Error('Missing sender: provide payload.from or SMTP_FROM');
  }

  if (message.to.length === 0) {
    throw new Error('Missing recipients: provide payload.to or SMTP_TO');
  }

  if (!message.text && !message.html) {
    throw new Error('Missing content: provide payload.text or payload.html');
  }

  return message;
}

function buildResendRequest(message, env) {
  if (!env.RESEND_API_KEY) {
    throw new Error('Missing RESEND_API_KEY');
  }

  const body = {
    from: message.from,
    to: message.to,
    subject: message.subject,
  };

  if (message.cc.length) body.cc = message.cc;
  if (message.bcc.length) body.bcc = message.bcc;
  if (message.text) body.text = message.text;
  if (message.html) body.html = message.html;
  if (message.replyTo) body.reply_to = message.replyTo;

  return {
    provider: 'resend',
    url: 'https://api.resend.com/emails',
    init: {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
  };
}

function buildMailgunRequest(message, env) {
  if (!env.MAILGUN_API_KEY) {
    throw new Error('Missing MAILGUN_API_KEY');
  }
  if (!env.MAILGUN_DOMAIN) {
    throw new Error('Missing MAILGUN_DOMAIN');
  }

  const form = new URLSearchParams();
  form.set('from', message.from);
  form.set('subject', message.subject);
  message.to.forEach((item) => form.append('to', item));
  message.cc.forEach((item) => form.append('cc', item));
  message.bcc.forEach((item) => form.append('bcc', item));
  if (message.text) form.set('text', message.text);
  if (message.html) form.set('html', message.html);
  if (message.replyTo) form.set('h:Reply-To', message.replyTo);

  return {
    provider: 'mailgun',
    url: `https://api.mailgun.net/v3/${env.MAILGUN_DOMAIN}/messages`,
    init: {
      method: 'POST',
      headers: {
        Authorization: `Basic ${base64Encode(`api:${env.MAILGUN_API_KEY}`)}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    },
  };
}

function getConfiguredProvider(payload, env) {
  return String(payload.provider || env.SMTP_PROVIDER || 'resend').toLowerCase();
}

async function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/smtp-config') {
      return jsonResponse(200, {
        provider: env.SMTP_PROVIDER || 'resend',
        host: env.SMTP_HOST || '',
        port: env.SMTP_PORT || '',
        secure: env.SMTP_SECURE || '',
        username: env.SMTP_USERNAME || '',
        from: env.SMTP_FROM || '',
        replyTo: env.SMTP_REPLY_TO || '',
      });
    }

    if (request.method !== 'POST' || url.pathname !== '/send') {
      return jsonResponse(404, {
        error: 'Not found',
        hint: 'Use POST /send with JSON payload or GET /smtp-config',
      });
    }

    let payload;
    try {
      payload = await request.json();
    } catch {
      return jsonResponse(400, { error: 'Invalid JSON body' });
    }

    try {
      const message = buildMessage(payload, env);
      const provider = getConfiguredProvider(payload, env);
      const target =
        provider === 'mailgun'
          ? buildMailgunRequest(message, env)
          : buildResendRequest(message, env);

      const providerResponse = await fetch(target.url, target.init);
      const responseText = await providerResponse.text();

      let data;
      try {
        data = JSON.parse(responseText);
      } catch {
        data = responseText;
      }

      return jsonResponse(providerResponse.status, {
        provider: target.provider,
        ok: providerResponse.ok,
        result: data,
      });
    } catch (error) {
      return jsonResponse(400, { error: error.message || 'Request failed' });
    }
  },
};

export {
  buildMailgunRequest,
  buildMessage,
  buildResendRequest,
  getConfiguredProvider,
  normalizeList,
};
