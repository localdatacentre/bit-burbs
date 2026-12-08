# Account server: codes only (spec for the player-account API)

The game now verifies accounts, resets passwords and changes passwords with
six-digit email codes only. The game side is live in `player-account.js`.
This spec is for the account server at
`https://bit-burbs-banksia-playtest.enchantingdish1.chatgpt.site/api/player-account`.

All requests are `POST` with a JSON body `{ "action": "...", ...fields }`, as today.

## 1. Emails: codes only, no links

- Remove every link from verification and password emails. No `#verifyEmail=`
  or `#resetPassword=` URLs, no buttons, no "click here".
- Every email shows one six-digit code, large and easy to read, plus who it is for
  (the username) and when it expires.
- Subject lines:
  - Verification: `Your Bit-Burbs code: 123456`
  - Password reset or change: `Your Bit-Burbs password code: 123456`
- Body (plain text and HTML), for example:

  > Your Bit-Burbs code is **123456**.
  > Enter it in the game to verify your account. It expires in 15 minutes.
  > If you didn't ask for this, you can ignore this email.

## 2. Codes

- Six digits (`000000`–`999999`), from a cryptographically secure random source.
- Store only a hash of the code, never the code itself.
- Expire after 15 minutes. Single use. Requesting a new code cancels older ones.
- At most 5 wrong attempts per code, then the code is cancelled and the player
  must request a new one.
- Rate limit sending: at most 1 email per 60 seconds and 5 per hour per account,
  plus a per-IP limit.

## 3. Capabilities

`capabilities` must return:

```json
{ "emailAccounts": true, "verificationCodes": true, "passwordCodes": true }
```

The game only shows the code-based password reset when `passwordCodes` is `true`.
Until then it falls back to the old reset email. **Turn `passwordCodes` on as soon
as the two actions in section 5 ship.**

## 4. Verification (already supported, change the email only)

- `signup` `{ name, email, password, cityKey? }` – unchanged, but the email holds
  only the code.
- `resendVerification` `{ name }` – unchanged, code-only email.
- `verifyCode` `{ name, code, password }` – unchanged. Returns the same session as `login`.

## 5. New: password reset and change by code

### `forgotCode` `{ login }`

- `login` is a username or an email.
- If the account exists and has a verified email, send a password code.
- Always reply `200 { "ok": true }` whether or not the account exists, so the
  reply never reveals which usernames or emails are registered.

### `resetCode` `{ login, code, password }`

- Check the code for that account (expiry, attempts, single use).
- Password rules as today: 12 to 256 UTF-8 bytes.
- On success: save the new password, sign out every other session for that
  account, and reply with the same session object that `login` returns.
- On a wrong or expired code: reply `400 { "error": "That code is wrong or has expired. Request a new one." }`.

The game uses these same two actions for **Change password** from in-game
Settings (it pre-fills the player's username).

## 6. Retire links

After `passwordCodes` is on:

- `verify` `{ token, password }` and `reset` `{ token, password }`: reply
  `410 { "error": "Links are no longer used. Use the code from your email." }`.
- `forgot` (the old link email): stop sending; reply as `forgotCode` does.
- Delete any stored link tokens.

## 7. Privacy

- Never reveal whether a username or email exists, in replies or timing.
- Never put a player's email or username in any public feed.
