# Chat integration

`../almonium-fe` learned most of what follows the hard way. Read this before
touching Stream Chat here, because the conventions below are shared state: they
live in the Stream application both clients talk to, and a client that guesses
at them will look correct in isolation and wrong next to the web app.

The mobile client implements them in `src/chat.ts` (the conventions, unit
tested), `src/chat-client.tsx` (the single connected client) and `app/chat/`
(the list and the room).

## Chat is not a tab

It is a pushed screen off Settings, and off a friend in People or on their
profile. Almonium Mobile rule 1 and section 07 of the build reference agree on
this. The reason is that the room is empty: a Chats tab on a new account opens
onto nothing, every session, in the most valuable space on the screen, and that
reads as an abandoned product rather than a discoverable feature. Broadcast
rooms do not change it - an announcement is what a bell is for.

**Promote chat to a tab when a fifth of weekly actives send or read a message
in a week.** That is the threshold; until the number arrives, this is settled.

Because chat is not a tab, the bell is the entire discovery path, so it carries
one count for everything waiting - unread notifications plus unread messages -
and the inbox it opens leads to Chats whenever messages are among them. On
desktop those are two indicators and nothing appears in both; on mobile there
is no chat icon for the second one to live on.

`docs/Almonium Social and Chat.dc.html` is the build reference for what these
screens should look like; its section 07 is the mobile one, and section 06
(column widths) is desktop only. Built here: the list and room frames, the
long-press sheet with its four actions, the unread divider and the landing
rule that goes with it.

Not built yet, all of it from the desktop sections: the archive (which
replaces the hidden-chats idea entirely, and on mobile lives in the header
overflow), search over the chat list, the row menu (archive, mark unread,
mute, clear history, delete, leave channel) and its leave confirmation, and
the footer action an announcement carries. The desktop message menu also
carries a reactions strip above its items; section 07 does not draw one on the
long-press sheet, so mobile has none until that is settled.

Two places where this file and the build reference disagree, and mobile follows
the reference: a broadcast room draws a mono code emblem (`DE`, `ALM`) rather
than fetching the hosted `{web-domain}/chat/logo-de.png`, and the header
subtitle names the language in English ("updates about German") rather than
splitting the channel's own name.

The reference says nothing about pagination, so the room fills that in: one
page of 30, `id_lt` from the oldest message held, and the SDK's own
`messagePagination.hasPrev` as the terminator rather than counting the page
that arrived. Opening a room lands on the unread divider rather than the
newest message, paging back until the boundary is loaded first, and the list
holds a scroll anchor so an arriving message cannot shove the read position.

## Getting a connected client

Stream is authenticated separately from the backend. The backend mints a Stream
user token and returns it on the user payload:

- `GET /users/me` includes `streamChatToken` (`UserService.java` fills it from
  `StreamChatService.generateStreamToken`).
- Connect with that token and the public Stream API key, using the user's
  backend UUID as the Stream user id. Every id below is that UUID.

**Do not persist the Stream token.** The web client deliberately strips it
before writing the user object to storage (`local-storage.service.ts`) and
refetches it from `/users/me`. Do the same: keep it in memory, treat it as a
credential, and let it come back with the user.

The backend creates the Stream user, joins the default channels, and creates
the self chat on signup (`StreamChatService.setupNewUser`). A client never
creates any of that.

## Channel types are the identity

There are three types, and **the type is the only reliable answer to "what kind
of channel is this?"** Do not branch on the channel's name. The web app used to
match on the literal string `'Private Chat'` and it was fragile in exactly the
ways you would expect - the moment a name is translated, renamed, or set by
another client, the check silently stops working.

| Type | What it is | Id | Name |
| --- | --- | --- | --- |
| `private` | A one-to-one DM between friends | `private_{friendshipId}` | none - see below |
| `self` | The user's own Saved Messages | the user's UUID | `Saved Messages` |
| `broadcast` | Read-only Almonium announcement rooms | `almonium`, `almonium-{lang}` | `Almonium`, `Almonium - Deutsch`, ... |

`broadcast` rooms exist for EN, DE, ES, FR and IT. Membership is managed by the
backend when a user adds or removes a target language; a client never joins or
leaves one on the user's behalf except through the explicit leave action.

### Private chats have no name

A DM is created with `members` and `created_by_id` and **no `name` field at
all**. It has no name of its own; it has an interlocutor. Derive the title from
the other member:

```ts
const other = Object.values(channel.state.members)
  .find(m => m.user?.id !== currentUserId)?.user;
const title = other?.name ?? fallback;
```

Older channels in Stream still carry a leftover `name: 'Private Chat'`. Branch
on the type *first*, so that value can never reach the screen.

### Saved Messages has no image

The self chat carries no `image` either. Draw the emblem locally - the web
client renders an inline bookmark glyph on a flat plum disc
(`--saved-emblem-fill: #872657`, ink `#FFF8F5`). Do not fetch a hosted icon,
and do not fall back to a letter avatar for it.

Broadcast channels *do* carry an `image`, served from the web client's own
domain (`{web-domain}/chat/logo-de.png`). Those are real URLs; render them.

## Broadcast channels are read only

Members cannot post to a `broadcast` channel. This is enforced in the Stream
channel type's permissions, not just in the UI - a send attempt fails at the
API. Render no composer there. The web client shows a footer reading "Only
Almonium posts in this channel" in place of the input.

Publishing goes through the backend: `POST /ops/chat/announcements` with
`{"language": "DE", "text": "..."}`, admin-only, sent server-side as the app's
own Stream user.

A post may carry a button: `ctaLabel` and `ctaUrl` in the request arrive as two
extra fields on the message. Draw it under the text. `ctaUrl` is a full address
or a path on the website (`/books/...`), which the phone opens there. A post
without a button offers the first link it holds.

Everything else on a broadcast channel is normal: reading, reactions, muting,
and leaving all work for members.

## Creating a DM

A DM belongs to a friendship, and its id is derived from the friendship id so
both sides land on the same channel without coordinating:

```ts
const channel = client.channel('private', `private_${friendshipId}`, {
  members: [currentUserId, recipientId],
  created_by_id: currentUserId,
});
await channel.create();
await channel.watch();
```

Do not invent a second id scheme (sorted user ids, a distinct channel, a
`messaging` type). The web client addresses the same channel as
`private:private_{friendshipId}` and rebuilds that cid from the friendship on
every deep link, so a divergent scheme means two users in two different rooms.

## Feature flags live in the Stream dashboard

Per-type toggles decide what the API will accept, so check them before building
UI for a feature:

- **Quotes** are the "Reply" action - inline quoted replies, on for `private`.
- **Threads** are off. There is no thread UI in the web client either; if
  mobile adds one, the type needs `Threads & Replies` plus the `CreateReply`
  permission, and the web client needs the matching panel.
- **Polls** are on for `broadcast` only, and nothing renders them yet.
- **Message counting** drives unread badges. It is on for `private`, off for
  `self` and `broadcast`, so those two never badge. That is deliberate.
- **Message reminders, pending messages, location sharing and delivery events**
  are off everywhere.

## Things that will bite

- **Never key behaviour on a channel's display name.** Type, always.
- **Never write a client-side "read only" check and call it enforcement.** The
  web client did, and for a while anyone could have posted into the language
  rooms through the API.
- **Do not create Stream users.** The backend owns that, and orphaned Stream
  accounts are a real problem it has to reconcile
  (`StreamUserReconciliationService`).
- **Coordinate DTO changes.** `streamChatToken` rides on the user payload both
  clients read; changing its shape breaks the other client silently, at
  connect time, in a way no test here will catch.

## Shared links in conversations

Paste a single Almonium URL at the end of a message. Both clients keep the
original Stream text for search, copy, quotes and Saved Messages. The text
before the link is the caption. The preview comes from the receiving app,
so a sender cannot supply a fake title, room status or separate destination.

The two clients keep matching parsers in `chat-embed.ts`. They accept the
configured website's `/c/{publicId}`, `/d/{shareId}`, `/books/{slug}`,
`/dictionary/{language}/{word}` (including a shared sense or word), and
`/play/cardgame/{roomId}`. Cards, decks and books use public reads. A
dictionary image uses the same sense prefix as the link. A room preview
reads the table once on display with the viewer's credentials. Opening the
table leaves joining to the player. A preview never records a share open.

Signed-in readers open the chat picker from the word or meaning share icon,
a kept card, a public book or an active shared card or deck. Guests keep the
system share action for dictionary links. Order friends by recent private
chats, using the current friendship list as the source of recipients. Send
the caption and URL together as plain text. Saved Messages uses the existing
self channel. Game invitations originate in the web lobby, with one private
message per selected friend.

### Single-card quiz answers

A card URL ending in `?quiz={round}` opens one four-choice question. Saved
Messages is solo practice. In a friendship DM, the sender waits and the
recipient sees that tapping a choice shares it. Both clients use a Stream
reaction of type `quiz_answer` on the original message. Its `quiz_url` is
the exact quiz link and `quiz_choice` is the selected text. This keeps
ordinary emoji and the original message intact. Stream identifies the player.
Read the recipient’s own reactions or the sender’s latest reactions on the
message, matching the message ID and URL so edits cannot inherit answers from
a different round. Each client checks the choice against the shared card.
