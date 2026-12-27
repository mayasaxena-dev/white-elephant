# White elephant

A white elephant gift swap for one shared screen. Gifts arrive by email and stay in wrapped boxes until someone opens them, so the facilitator can play too. It is a static site with no build step and no server.

## Getting gifts in without spoilers

- **Sealed by guests:** send guests `wrap.html`. It turns a picture into a scrambled `.txt` file, which they email to the facilitator. Drop the attachments on the setup page.
- **Already in an inbox:** in Gmail on a computer, tick the emails in the list without opening them, choose **More > Forward as attachment**, and send them to yourself. Drop the attached `.eml` files on the setup page. A saved copy of the whole forwarded email also works.

The setup page never shows a picture, file name, subject or description. It takes the giver's name from the email (the original sender, for forwards) and adds that person as a player. Names can be edited.

Sealed files are scrambled, not encrypted. They prevent accidental spoilers, not deliberate peeking.

## Rules

- Players sit in a circle in turn order, clockwise from the top. Each wrapped gift starts with the person who brought it. An opened gift moves to an inner circle, in front of the person holding it.
- On a turn, a player opens a wrapped gift or steals an opened one. Drag a wrapped gift into the middle or an opened gift to the player, or select it and use the button.
- The person stolen from goes next and can't take the same gift straight back.
- A player can't open their own gift unless it is the last one wrapped.
- Each open and steal is announced by name: "Ana opened Ben's gift", "Cleo stole a gift from Ana".
- A gift locks after three steals.
- Optionally, the first player gets one last swap at the end.

## Data

Pictures and names are stored in the browser (IndexedDB) and are not uploaded. The game survives a page reload. If an email links to a picture instead of attaching it, the picture is loaded from the address in the email.

## Development

```bash
python3 -m http.server
```

```bash
npm test
```

After changing a `.js` or `.css` file, update the version tags that keep browsers from mixing old and new cached files:

```bash
npm run stamp
```

GitHub Pages: **Settings > Pages > Deploy from a branch**, `main`, `/ (root)`.
