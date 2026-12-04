# admit two

A small web app for making a ticket invite. You design a ticket, add an optional voice note, and get a link. The whole invite lives in the link, so the app needs no server.

I built it from a reel by @roza.bui. I wrote all the code myself and used none of the original's code or assets.

Live at https://jkurn.github.io/admit-two/

## How it works

The create page packs your ticket into bytes and compresses them with `CompressionStream("deflate-raw")`. It writes the result as base64url after `#t=` in the link. When someone opens the link, their browser rebuilds the ticket from the hash. The hash never leaves your device, because browsers do not send it to a server.

- A voice note is low-bitrate Opus, recorded at about 12 kbps. The recorder stops at 15 seconds.
- A 15 second note makes a link of about 20,000 characters. The create page shows the link length and warns past 40,000.
- Links over 60,000 characters do not open. Any link the page cannot read gets a friendly message.

## Limits

- Titles run 1 to 30 characters.
- Notes run 1 to 34 characters.
- Names run 0 to 20 characters.
- The date must be a real day. The time must be on the hour or half hour.
- A voice note can be up to 15 seconds and 40,000 bytes.

## Files

- `index.html` is the landing page and the invite view. A link with `#t=` opens the invite.
- `create.html` holds the design form, the recorder, and the link tools (copy and share).
- `codec.js` encodes and decodes the link. It also runs in Node 18 and later.
- `ticket.js`, `home.js`, `invite.js`, `create.js`, and `app.css` hold the rest of the app.

All paths are relative, so the app works under `/admit-two/`. There is no build step.

## Run it locally

```
python3 -m http.server 8000
```

Open http://127.0.0.1:8000. The microphone works on `localhost` and on `https` pages only.

## Notes

- Anyone with a link can read the ticket and hear the voice note. Do not put secrets in a ticket.
- Fonts load from Google Fonts.
- Browsers need `CompressionStream` with `deflate-raw`. Chrome 80 and later, Firefox 113 and later, and Safari 16.4 and later have it.
