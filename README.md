# Secret Santa Cat

A small Christmas sprite game. You play as a cat: a paw, a miao, and a row of people in Santa hats. It is a static page, so the same files run from this folder and from GitHub Pages.

## Play it on your computer

1. Open this folder.
2. Double-click `index.html`. It opens in your browser. Nothing to install.
3. Click the page once. Browsers block sound until you do. The miao plays only when you press Miao. It is the classic miao from [SoundEffectsFactory](https://www.youtube.com/watch?v=su6_bKJJk74), which they publish as a royalty-free sound effect. Quiet background music starts with the first click: a jazz waltz version of "Silent Night" (public domain) over a crackling fire, synthesised in the browser by `js/music.js`, so there is no music file to download. Press N or the Music button to turn it off or on; the miao, slap, and the sleigh bells on a flip still play, and the choice is remembered.
4. Use the keyboard or the buttons along the bottom:
   - Left / Right, or A / D: previous / next person
   - S or Space: slap. A paw print stays on their cheek for about a second.
   - F: middle claw. Their face turns angry, the same as a slap.
   - M: miao

Each person is a 16-bit face cut along the outline of their hair, down to the chin, with the neck left out, wearing a pixel-art Christmas jumper and Santa hat. The happy face is the one at rest. The angry face replaces it after a slap or a flip. To add someone, put `faces/13-happy.png` and `faces/13-angry.png` next to the others and append `{ happy, angry, chin }` in `js/people.js`, where `chin` is how far down the picture the chin sits (1 when nothing hangs below it).

The room, jumpers, hat, and paw are pixel-art images in `sprites/`.

If the page is blank, the browser is blocking files opened from disk. From this folder, with Python installed:

```bash
python -m http.server 8080
```

Then open http://localhost:8080

## Put it on GitHub Pages

Do this after you have played the game locally. These steps publish the folder as a website. A free GitHub Pages site has to be a **public** repository, so anyone with the link can see the photos.

1. Install [Git](https://git-scm.com/) if you do not have it.
2. On GitHub, create a new repository named `secret-santa-cat`. Set it to **Public**. Leave “Add a README” unchecked, because this folder already has one.
3. In this folder, replace `YOUR_USER` with your GitHub username and run:

```bash
git init
git add .
git commit -m "Add secret santa cat game"
git branch -M main
git remote add origin https://github.com/YOUR_USER/secret-santa-cat.git
git push -u origin main
```

4. On GitHub open the repository, then **Settings → Pages → Build and deployment → Deploy from a branch**. Choose branch `main` and folder `/ (root)`, then Save.
5. Wait until the Pages deploy finishes. The green box on Settings → Pages, or the Actions tab, shows when it is done.
6. Open `https://YOUR_USER.github.io/secret-santa-cat/`. Click once so the miao can play, then use the same keys.

If that address 404s, check that `index.html` is on `main` at the repository root, and that Pages is set to branch `main` and folder `/ (root)`, not `/docs`.
