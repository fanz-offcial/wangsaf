# <div align='center'>KelraCode</div>

<p align="center">

  <img src="https://ganga--link--ghhzdp9sv8hk.code.run/i/z8u9jfez5n.jpg" width="180" alt="KelraCode"/>

</p>

<div align='center'>

[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![GitHub](https://img.shields.io/badge/source-GitHub-black.svg)](https://github.com/KelraCode/Wangsaf)
[![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](package.json)

A WebSockets library for interacting with WhatsApp Web, maintained under the **KelraCode** brand.
This project is a fork built on top of [Baileys](https://github.com/WhiskeySockets/Baileys) by WhiskeySockets.

</div>

---

## Installation

Requires **Node.js 20+** (this package is ESM-only; see [Import](#import)).

Directly from GitHub:

```bash
npm install github:KelraCode/Wangsaf
```

Or add it to your `package.json` manually:

```json
{
  "dependencies": {
    "@whiskeysockets/baileys": "github:KelraCode/Wangsaf",
    "jimp": "^1.6.1"
  }
}
```

Already have a bot built on the original `@whiskeysockets/baileys` and don't want to change every
`require`/`import` in your codebase? Keep using the original package name:

```javascript
const {
  default: makeWASocket
} = require('@whiskeysockets/baileys');
```

You can also pin to a specific branch or commit:

```bash
npm install github:KelraCode/Wangsaf#main
```

## Import

ESM (works on every supported Node.js version):

```javascript
import makeWASocket, { Browsers, DisconnectReason } from '@whiskeysockets/baileys';
```

CommonJS: the package is ESM-only, so `require()` only works on Node.js 22.12+ or 20.19+
(Node's `require(esm)` support). On older versions use `import` instead.

```javascript
const {
  default: makeWASocket,
  // other exports
} = require('@whiskeysockets/baileys');
```

---

# Connecting To WhatsApp

## With QR Code

```javascript
const {
  default: makeWASocket,
  Browsers
} = require('@whiskeysockets/baileys');

const client = makeWASocket({
  browser: Browsers.macOS('Chrome')
});

// `printQRInTerminal` is deprecated: the QR string now arrives via connection.update.
// Render it with your own QR library (e.g. qrcode-terminal) if you want it in the terminal.
client.ev.on('connection.update', ({ connection, qr }) => {
  if (qr) console.log('Scan this QR string:', qr);
  if (connection === 'open') console.log('Connected');
});
```

## Connect With Pairing Code

```javascript
const {
  default: makeWASocket,
  fetchLatestWaWebVersion,
  Browsers
} = require('@whiskeysockets/baileys');

async function start() {
  // fetchLatestWaWebVersion() resolves to { version, isLatest, error? }
  const { version } = await fetchLatestWaWebVersion();

  const client = makeWASocket({
    browser: Browsers.macOS('Chrome'),
    printQRInTerminal: false,
    version,
    aiLabel: false // set true to show an AI label on messages sent by the bot
    // other options
  });

  const number = "628XXXXXXXXXX";
  const code = await client.requestPairingCode(number.trim()); // or (number, "YYYYYYYY") for a custom pairing code

  console.log("Your pairing code: " + code);
}

start();
```

# Storing Data

```javascript
const {
  default: makeWASocket,
  makeInMemoryStore
} = require('@whiskeysockets/baileys');
const pino = require('pino');

const store = makeInMemoryStore({
  logger: pino().child({ level: 'silent', stream: 'store' })
});
const client = makeWASocket({
  // options
});
store.bind(client.ev);

client.ev.on('contacts.upsert', () => {
  console.log('New contact: ' + Object.values(store.contacts()));
});
```

# Sending Messages

## Send / relay a message with `noSelfSync`

`noSelfSync` is a `relayMessage` option (private/1-on-1 chats only) that controls whether the
message is also synced to your **other own linked devices** (other phones/WhatsApp Web sessions
logged into the same account). It does not affect delivery to the recipient.

- **`noSelfSync: true`** — the message is sent to the recipient as normal, but is **not** synced
  to your other own devices. Useful when you don't want a message to show up on your other
  linked sessions (e.g. silent/automated sends from a bot account).
- **`noSelfSync: false`** (default) — normal behavior. The message is sent to the recipient and
  also synced to your other own devices, so it appears everywhere you're logged in, just like
  sending from the official WhatsApp app.

```javascript
// Sent to the recipient, but NOT synced to your other devices
await client.relayMessage(m.chat, {
  conversation: "Hello from KelraCode"
}, {
  noSelfSync: true
});

// Sent to the recipient AND synced to your other devices (default behavior)
await client.relayMessage(m.chat, {
  conversation: "Hello from KelraCode"
}, {
  noSelfSync: false
});

// Also works through sendMessage
await client.sendMessage(m.chat, {
  text: "Hello from KelraCode"
}, {
  noSelfSync: true
});
```

## Send an orderMessage

```javascript
const fs = require('fs');
const thumbnail = fs.readFileSync('./kelrathumb.jpg');

await client.sendMessage(m.chat, {
  thumbnail,
  message: "Order summary",
  orderTitle: "My Store",
  totalAmount1000: 72502,
  totalCurrencyCode: "IDR"
}, { quoted: m });
```

## Send a pollResultSnapshotMessage

```javascript
await client.sendMessage(m.chat, {
  pollResultMessage: {
    name: "My Poll",
    options: [
      { optionName: "Option 1" },
      { optionName: "Option 2" }
    ],
    newsletter: {
      newsletterName: "0X8 - Society",
      newsletterJid: "120363424944937940@newsletter"
    }
  }
});
```

## Send a productMessage

```javascript
await client.relayMessage(m.chat, {
  productMessage: {
    title: "Product.pdf",
    description: "Product description",
    thumbnail: { url: "./kelrathumb.jpg" },
    productId: "EXAMPLE_TOKEN",
    retailerId: "EXAMPLE_RETAILER_ID",
    url: "https://example.com",
    body: "Body text",
    footer: "Footer",
    buttons: [
      {
        name: "cta_url",
        buttonParamsJson: "{\"display_text\":\"Visit\",\"url\":\"https://example.com\"}"
      }
    ],
    priceAmount1000: 72502,
    currencyCode: "IDR"
  }
});
```

## Send an interactiveMessage

```javascript
await client.sendMessage(m.chat, {
  image: { url: "./kelraimg.jpg" },
  text: "body",
  title: "title", // required when sending media
  footer: "footer",
  interactiveButtons: [
    {
      name: "single_select",
      buttonParamsJson: JSON.stringify({
        title: "\0"
      })
    }
  ],
  messageParams: JSON.stringify({
    bottom_sheet: {
      /** other params **/
    }
  })
});
```

## Send a member label

```javascript
await client.sendMessage(m.chat, {
  groupLabel: {
    labelText: "Tagged members appear here"
  }
});
```

## Send a message to group members

```javascript
await client.sendMessageMembers(m.chat, {
  extendedTextMessage: {
    text: "Hello members"
  }
}, {});
```

# Simple sendMessage Helpers

## Send text

```javascript
await client.sendText(m.chat, "Hello!", {
  contextInfo: {
    mentionedJid: [m.chat]
  }
}, {
  key: {
    remoteJid: "status@broadcast",
    participant: m.sender,
    fromMe: true
  },
  message: {
    conversation: "\0"
  }
});
```

## Send image

```javascript
await client.sendImage(m.chat, { url: "./kelraimg.jpg" }, "Caption", {
  contextInfo: {
    mentionedJid: [m.chat]
  }
}, {
  key: {
    remoteJid: "status@broadcast",
    participant: m.sender,
    fromMe: true
  },
  message: {
    conversation: "\0"
  }
});
```

## Send video

```javascript
await client.sendVideo(m.chat, { url: "./video.mp4" }, "Caption", {
  contextInfo: {
    mentionedJid: [m.chat]
  }
}, {
  key: {
    remoteJid: "status@broadcast",
    participant: m.sender,
    fromMe: true
  },
  message: {
    conversation: "\0"
  }
});
```

## Send audio

```javascript
await client.sendAudio(m.chat, { url: "./kelraaudio.mp3" }, {
  contextInfo: {
    mentionedJid: [m.chat]
  }
}, {
  key: {
    remoteJid: "status@broadcast",
    participant: m.sender,
    fromMe: true
  },
  message: {
    conversation: "\0"
  }
});
```

## Send location

```javascript
await client.sendLocation(m.chat, "Caption", 90.0, 90.0, "https://example.com", "1234567890", {
  contextInfo: {
    mentionedJid: [m.chat]
  }
}, {
  key: {
    remoteJid: "status@broadcast",
    participant: m.sender,
    fromMe: true
  },
  message: {
    conversation: "\0"
  }
});
```

## Send poll

```javascript
await client.sendPoll(m.chat, "Pick one", ["1", "2", "3"], true, {
  contextInfo: {
    mentionedJid: [m.chat]
  }
}, {
  key: {
    remoteJid: "status@broadcast",
    participant: m.sender,
    fromMe: true
  },
  message: {
    conversation: "\0"
  }
});
```

## Send quiz

```javascript
await client.sendQuiz(m.chat, "Quiz question", ["1", "2", "3"], "2", {
  contextInfo: {
    mentionedJid: [m.chat]
  }
}, {
  key: {
    remoteJid: "status@broadcast",
    participant: m.sender,
    fromMe: true
  }
});
```

## Send status mention

```javascript
await client.statusMention(m.chat, {
  extendedTextMessage: {
    text: "Mentioned in status"
  }
});
```

---

# Merged Features (1.1.0)

WaBail 1.1.0 merges the extra layers of the `wbails` fork on top of the KelraCode core:

- `sock.*` privacy, interop, GraphQL/Wamo and message-builder layers (see `lib/Socket/privacy.js`, `interop.js`, `graphql.js`, `message-builder.js`)
- Extra USync protocols: business, picture, text status, sidelist, feature (`lib/WAUSync/`)
- Sticker pack messages (`{ stickerPacks: {...} }`) and sticker metadata helpers (`lib/Utils/sticker.js`, needs `ffmpeg` in `PATH` for sticker conversion)
- `useSqliteAuthState` (needs Node 22.5+ because it uses `node:sqlite`; loaded lazily, so Node 20 is unaffected unless you call it)
- `makeInMemoryStore` persistence helpers: `writeToFile`, `readFromFile`, `writeToFileInterval`
- 1:1 `cstoken` fallback: stores the NCT salt from app-state sync and attaches `cstoken` on private sends that have no `tctoken`. Disable per message with `{ cstoken: false }`.

The newsletter implementation is the one from WaBail (`lib/Socket/newsletter.js`) and is used unchanged.

## Private chat vs group notes

- Reply to `msg.key.remoteJid` as-is. In private chats it can be `@lid`; the phone-number form is in `msg.key.remoteJidAlt`.
- In groups the sender is `msg.key.participant` (alt in `msg.key.participantAlt`).
- If a send to a user cannot resolve any of the recipient's devices, `relayMessage` now throws `421` instead of silently reporting success.

# Credits

KelraCode is a fork of [Baileys](https://github.com/WhiskeySockets/Baileys), originally created by
[Adhiraj Singh](https://github.com/adiwajshing) and maintained by the WhiskeySockets community.
All credit for the underlying protocol implementation goes to the original authors and contributors.
See [LICENSE](LICENSE) for the full license text and copyright notices.

# Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on reporting issues and submitting pull requests.

# Disclaimer

This is **not** an official WhatsApp product. Use of this library to send bulk or unsolicited messages
may violate WhatsApp's Terms of Service and can result in your number being banned. Use responsibly.
