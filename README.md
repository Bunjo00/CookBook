# 📖 Sille's Cookbook

A cute little online recipe book, made for Sille 💕

It works on phones and computers. On a phone, open the site and tap **Share → Add to Home Screen** (iPhone) or **⋮ → Install app** (Android), and it opens full screen like a real app.

## What's inside

- **Ribbon intro 🎀**: the book starts wrapped in a satin ribbon. Pull the bow to untie it, and the cover flips open with a soft paper-flutter sound. You can skip it, and a switch on the same page turns it off. The switch is also in Settings.
- **Editable cover**: change the engraved name, the line underneath, and the cover color. The lettering can be pressed in, gold foil or silver foil. You can also pick an emblem or put a photo on the cover, and change the bookmark and gift-ribbon colors.
- **Sections 📑**: tabs like chapters in the book (🧁 Baking, 🍳 Cooking, 🥞 Breakfast, 🍵 Drinks…). Tap a tab to see that chapter. **✎ Sections** lets you rename them, change the emoji and color, move them up or down, add new ones, or delete one (its recipes stay in the book, just unsorted). Pick a recipe's section while writing it.
- **Nothing gets lost 🗑**: deleting a recipe, note, photo or voice memo moves it to **Settings → Recently deleted**, with an Undo button right away. Restore puts it back exactly as it was. Only "delete forever" in that folder really erases anything.
- **Kitchen shelf 🫙**: the jars are ingredients that the app finds in your recipes by itself ("2 large eggs, beaten" becomes 🥚 egg). Tap the ones you have at home and the book shows **Ready to cook ✅** and **Almost! missing 1–2 🛒** recipes. Salt, pepper, oil, water and baking soda or powder are treated as always at home.
- **Write it like a book ✍️**: tap **+** and write the recipe on a lined page, just like on paper. The first line is the name, lines with amounts become ingredients, and numbered lines become steps. "Serves 4 · Prep 10 min" sets the times, and #words become tags. The flip card builds itself as you write (next to the page on PC and tablet, or tap 👀 See the card on a phone). Editing a recipe opens it back up as a page, and the 📋 Form button is there if you prefer boxes.
- **Journal tabs**: under the writing page there are **✍️ Write · ⏱ Timer · 📝 Note · 🎙️ Voice · 📷 Photos** tabs. **Timer** has a dial you spin like a real kitchen timer (one turn = 60 min, keep spinning for hours), or tap the number to type it, then put it on the step you're typing, with its own name (like "pasta water"), written into the page as `(⏱ 10 min · pasta water)`. **Note**, **Voice** and **Photos** let you pin a designed note, record a memo or add photos while writing, and they save with the recipe.
- **Timers pinned on the page**: every step with a timer gets a little ⏱ badge right beside its line in the journal. Tap it to start, and it counts down there while it runs. The step you're typing on shows a ＋⏱ badge to add one.
- **Fix detected ingredients**: on the writing page, or with ✏️ fix on a recipe page, tap ✎ to rename a detected ingredient, ✕ to remove it, or ＋ add to add a missing one. Fixed ingredients become their own jars on the kitchen shelf.
- **Named timers**: every timer has a name, taken from its step automatically or typed by you. The name shows while it runs, and you can tap a running timer's name to rename it.
- **Note designer 📝**: notes come in ready-made designs (sticky note, love note, notebook page, Grandma's card, kraft tag, café chalkboard, receipt, grid journal, dreamy cloud, torn page). Every part can be changed: paper, paper and ink colors, handwriting font, size, alignment, tape, washi tape, pin or paperclip, a sticker and a little tilt. Save a look as **★ My design** to reuse it, and tap any note to edit it later.
- **Flip cards**: the front shows the photo, name and time. Tap a card to flip it and see the ingredients with amounts, plus a servings − / + switch.
- **Recipe pages**: a tickable ingredient list, numbered steps, and ⏱ timer buttons that appear on their own when a step mentions minutes.
- **Photos 📸** (as polaroids), **voice memos 🎙️** and **sticky notes 📝** on every recipe.
- **Kitchen timer ⏱**: the ⏱ button (on the home page, recipe pages and the writing page) opens the same spin dial with quick times (1, 5, 10, 15, 30, 45 min, 1 h) and a name for the timer. The writing page also lists the timers it found in your steps, each with a start button.
- **Timers**: you can run several at once. They chime, vibrate, and keep going if you reload the page.
- **Cook mode 👩‍🍳**: big text, one step at a time, swipe to move between steps, and the screen stays awake.
- **Themes**: the theme follows the seasons automatically (❄️ Snowy Cocoa, 🌸 Cherry Blossom, 🍋 Lemon Picnic, 🍁 Maple Café), or you can pick one, including Strawberry Milk, Matcha Café and Grandma's Recipe Box. Night mode can switch on by itself in the evening. The background pattern and the floating snow, petals or leaves can be adjusted or turned off.

## How it's built

- Plain HTML, CSS and JavaScript, with no build step. That's why it runs directly on GitHub Pages.
- [Supabase](https://supabase.com) stores the data (tables prefixed `cb_`) and keeps photos and voice memos in a private `cookbook` storage bucket.
- Only signed-in people who entered the **secret book code** once can see or change anything (enforced with row level security).
- `?local` at the end of the URL runs a demo that saves only on that device. It's handy for testing.

## Put it online with GitHub Pages

1. In your **CookBook** repository, upload all of these files (the files themselves, not the folder they're in).
2. Go to the repository's **Settings → Pages**. Under "Build and deployment", choose **Deploy from a branch**, then **main** and **/ (root)**, and save.
3. After a minute, the site is at `https://YOUR-USERNAME.github.io/CookBook/` (the capital letters matter).
4. In Supabase, open **Authentication → URL Configuration**:
   - Set **Site URL** to that address.
   - Add the same address under **Redirect URLs**.

   This makes the confirmation and magic-link emails come back to the cookbook.

## Inviting Sille (or anyone)

1. Open the cookbook and sign in yourself first. Type any email and password and tap **Let me in**. That one button works for both new and returning people.
2. Go to **Settings → Account → 💌 Share invite link** and send her the link.
3. She taps it, picks an email and password, and she's in. She never has to type a code.
4. The first time, each of you picks a name and an emoji, like **— Sille 🍓**. That signature shows on your notes, voice memos and recipes, so you can tell who wrote what. You can change it in **Settings → Account → My signature**.

Other options in **Settings → Account**:
- **Book code:** change it if an invite link ever ends up somewhere it shouldn't. Old links stop working, and people already inside stay in.
- **Change my password**
- **Forgot password?** On the sign-in screen, this emails a one-tap sign-in link.

Depending on your Supabase settings, new accounts may get a "confirm your email" message first. That's one tap in the email, and then the cookbook opens by itself.

## Files

| File | What it is |
|---|---|
| `index.html` | The page |
| `styles.css` | All the cute 🎀 |
| `app.js` | The app |
| `config.js` | Supabase address and publishable key (safe to be public) |
| `sw.js`, `manifest.webmanifest`, `icon*` | Lets it install like a phone app |
| `supabase/schema.sql` | The database setup, if you ever need to rebuild it |
